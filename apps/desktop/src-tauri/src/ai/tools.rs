//! Bounded PDF readers and page proposals. Tools cannot modify files or the workspace.
use super::{Provider, Request, Value, Worker, json};
use pagesplice_pdf::{InsertPosition, valid_page_proposal};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const PROPOSE_PAGES: &str = "propose_pdf_pages";

#[derive(Serialize)]
pub struct PageProposal {
    pages: Vec<String>,
    position: InsertPosition,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Placement {
    Start,
    End,
    Before,
    After,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ProposalArguments {
    pages: Vec<String>,
    placement: Placement,
    page: Option<usize>,
}

fn parse_proposal(call: &Call, page_ids: &[Uuid]) -> Result<PageProposal, &'static str> {
    let args: ProposalArguments = serde_json::from_value(call.arguments.clone())
        .map_err(|_| "Provide pages, a placement, and a page number for before or after")?;
    if !valid_page_proposal(&args.pages) {
        return Err("Provide 1–5 nonempty Markdown sections, up to 12 KiB total");
    }
    let position = match (args.placement, args.page) {
        (Placement::Start, None) => InsertPosition::Start,
        (Placement::End, None) => InsertPosition::End,
        (placement @ (Placement::Before | Placement::After), Some(number)) => {
            let page_id = number
                .checked_sub(1)
                .and_then(|index| page_ids.get(index))
                .copied()
                .ok_or("The destination is outside the attached pages")?;
            if matches!(placement, Placement::Before) {
                InsertPosition::Before { page_id }
            } else {
                InsertPosition::After { page_id }
            }
        }
        _ => return Err("Use a page number only with before or after"),
    };
    Ok(PageProposal {
        pages: args.pages,
        position,
    })
}

pub fn propose(
    call: &Call,
    page_ids: &[Uuid],
    can_edit: bool,
    proposal: &mut Option<PageProposal>,
) -> ResultData {
    let value = if !can_edit {
        json!({"error":"This PDF does not permit page insertion"})
    } else if proposal.is_some() {
        json!({"error":"One proposal is allowed per answer. Keep the proposal already submitted."})
    } else {
        match parse_proposal(call, page_ids) {
            Ok(parsed) => {
                *proposal = Some(parsed);
                json!({"status":"awaiting_user_review","message":"The proposal is ready. The user can review and add it. The PDF has not changed."})
            }
            Err(error) => json!({"error":error}),
        }
    };
    ResultData { value, image: None }
}

#[derive(Clone, Debug)]
pub struct Call {
    pub id: String,
    pub name: String,
    pub arguments: Value,
}
pub struct ResultData {
    pub value: Value,
    pub image: Option<String>,
}
fn declarations() -> Vec<(&'static str, &'static str, Value)> {
    vec![
        (
            "get_pdf_info",
            "Get the attached PDF's name, page count and page numbering. This is the current edited PDF snapshot.",
            json!({"type":"object","properties":{},"additionalProperties":false}),
        ),
        (
            "read_pdf_page",
            "Read exact embedded text from a 1-based page of the attached PDF. Use next_offset to continue long pages.",
            json!({"type":"object","properties":{"page":{"type":"integer","minimum":1},"offset":{"type":"integer","minimum":0}},"required":["page"],"additionalProperties":false}),
        ),
        (
            "search_pdf",
            "Find a phrase in the attached PDF's embedded text. Returns page numbers and excerpts; never searches other files.",
            json!({"type":"object","properties":{"query":{"type":"string","maxLength":256}},"required":["query"],"additionalProperties":false}),
        ),
        (
            "view_pdf_page",
            "Inspect an image of a page from the attached PDF, including diagrams, scans and unsaved image edits. Requires a vision-capable model.",
            json!({"type":"object","properties":{"page":{"type":"integer","minimum":1}},"required":["page"],"additionalProperties":false}),
        ),
        (
            PROPOSE_PAGES,
            "When the user explicitly requests new pages, draft the full page content here for review. Each Markdown section begins on a new PDF page and may continue if too long. Use concise English, headings and readable paragraphs. Use end if no destination is specified. Before and after use a 1-based page number from the attached PDF or selected pages. The tool prepares a proposal; only the user can add it.",
            json!({"type":"object","properties":{"pages":{"type":"array","minItems":1,"maxItems":5,"items":{"type":"string"}},"placement":{"type":"string","enum":["start","end","before","after"]},"page":{"type":"integer","minimum":1}},"required":["pages","placement"],"additionalProperties":false}),
        ),
    ]
}
pub fn definitions(provider: Provider) -> Value {
    let declarations = declarations();
    match provider {
        Provider::Openai=>json!(declarations.into_iter().map(|(name,description,parameters)|json!({"type":"function","name":name,"description":description,"parameters":parameters,"strict":false})).collect::<Vec<_>>()),
        Provider::Compatible=>json!(declarations.into_iter().map(|(name,description,parameters)|json!({"type":"function","function":{"name":name,"description":description,"parameters":parameters}})).collect::<Vec<_>>()),
        Provider::Anthropic=>json!(declarations.into_iter().map(|(name,description,input_schema)|json!({"name":name,"description":description,"input_schema":input_schema})).collect::<Vec<_>>()),
        Provider::Gemini=>json!([{"functionDeclarations":declarations.into_iter().map(|(name,description,parameters)|json!({"name":name,"description":description,"parametersJsonSchema":parameters})).collect::<Vec<_>>()}]),
    }
}
pub async fn execute(worker: Worker, snapshot: &Value, call: &Call) -> ResultData {
    let failure = |message: &str| ResultData {
        value: json!({"error":message}),
        image: None,
    };
    let Some(args) = call.arguments.as_object() else {
        return failure("Tool arguments must be an object");
    };
    let allowed: &[&str] = match call.name.as_str() {
        "get_pdf_info" => &[],
        "read_pdf_page" => &["page", "offset"],
        "view_pdf_page" => &["page"],
        "search_pdf" => &["query"],
        _ => return failure("Unknown PDF tool"),
    };
    if args.keys().any(|key| !allowed.contains(&key.as_str())) {
        return failure("Unexpected tool argument; only the attached PDF can be accessed");
    }
    if call.name == "get_pdf_info" {
        return ResultData {
            value: json!({"name":snapshot["name"],"page_count":snapshot["page_ids"].as_array().map_or(0,Vec::len),"numbering":"1-based order of the attached PDF or selected pages","version":"Frozen current-workspace snapshot, including unsaved edits"}),
            image: None,
        };
    }
    let mut page = None;
    let mut query = None;
    let mut offset = 0;
    if call.name == "search_pdf" {
        let Some(value) = args
            .get("query")
            .and_then(Value::as_str)
            .filter(|s| !s.trim().is_empty() && s.len() <= 256)
        else {
            return failure("Search for 1–256 characters");
        };
        query = Some(value.to_string());
    } else {
        let Some(number) = args
            .get("page")
            .and_then(Value::as_u64)
            .filter(|p| *p > 0 && *p <= snapshot["page_ids"].as_array().map_or(0, Vec::len) as u64)
        else {
            return failure("Page is outside the attached PDF");
        };
        page = Some(number as usize);
        if let Some(value) = args.get("offset") {
            let Some(value) = value.as_u64().filter(|v| *v <= 10_000_000) else {
                return failure("Invalid text offset");
            };
            offset = value as usize;
        }
    }
    let data = snapshot["data"].as_str().unwrap_or("").to_string();
    let image = call.name == "view_pdf_page";
    let result = tauri::async_runtime::spawn_blocking(move || {
        worker.request(Request::AiReadSnapshot {
            data,
            page,
            offset,
            query,
            image,
        })
    })
    .await;
    match result {
        Ok(Ok(mut value)) => {
            let image = value
                .as_object_mut()
                .and_then(|v| v.remove("image"))
                .and_then(|v| v.as_str().map(str::to_string));
            ResultData { value, image }
        }
        _ => failure("Could not read this PDF page. Check the page number or try another page."),
    }
}
fn image_data(image: &str) -> &str {
    image.split_once(',').map_or("", |(_, data)| data)
}
pub fn append_results(
    provider: Provider,
    body: &mut Value,
    assistant: Value,
    results: Vec<(Call, ResultData)>,
) {
    match provider {
        Provider::Openai => {
            let input = body["input"].as_array_mut().unwrap();
            input.extend(assistant.as_array().cloned().unwrap_or_default());
            for (call, result) in results {
                let mut content =
                    vec![json!({"type":"input_text","text":result.value.to_string()})];
                if let Some(image) = result.image {
                    content.push(json!({"type":"input_image","image_url":image}));
                }
                input.push(
                    json!({"type":"function_call_output","call_id":call.id,"output":content}),
                );
            }
        }
        Provider::Anthropic => {
            let messages = body["messages"].as_array_mut().unwrap();
            messages.push(json!({"role":"assistant","content":assistant}));
            let content=results.into_iter().map(|(call,result)| {
                let mut content=vec![json!({"type":"text","text":result.value.to_string()})];
                if let Some(image)=result.image {content.push(json!({"type":"image","source":{"type":"base64","media_type":"image/jpeg","data":image_data(&image)}}));}
                json!({"type":"tool_result","tool_use_id":call.id,"content":content})
            }).collect::<Vec<_>>();
            messages.push(json!({"role":"user","content":content}));
        }
        Provider::Gemini => {
            let contents = body["contents"].as_array_mut().unwrap();
            contents.push(json!({"role":"model","parts":assistant}));
            let mut parts = Vec::new();
            for (call, result) in results {
                let mut response = json!({"name":call.name,"response":result.value});
                if !call.id.is_empty() {
                    response["id"] = json!(call.id);
                }
                parts.push(json!({"functionResponse":response}));
                if let Some(image) = result.image {
                    parts.push(
                        json!({"inlineData":{"mimeType":"image/jpeg","data":image_data(&image)}}),
                    );
                }
            }
            contents.push(json!({"role":"user","parts":parts}));
        }
        Provider::Compatible => {
            let messages = body["messages"].as_array_mut().unwrap();
            messages.push(assistant);
            let mut images = Vec::new();
            for (call, result) in results {
                messages.push(json!({"role":"tool","tool_call_id":call.id,"content":result.value.to_string()}));
                if let Some(image) = result.image {
                    images.push(json!({"type":"text","text":format!("Image of PDF page requested with {}",call.name)}));
                    images.push(json!({"type":"image_url","image_url":{"url":image}}));
                }
            }
            if !images.is_empty() {
                messages.push(json!({"role":"user","content":images}));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn proposals_resolve_attachment_positions_without_allowing_file_access() {
        let ids = [Uuid::new_v4(), Uuid::new_v4()];
        let make_call = |arguments| Call {
            id: "proposal".into(),
            name: PROPOSE_PAGES.into(),
            arguments,
        };
        let call =
            make_call(json!({"pages":["# Summary", "## Appendix"],"placement":"after","page":2}));
        let mut proposal = None;
        assert!(propose(&call, &ids, false, &mut proposal).value["error"].is_string());
        assert!(proposal.is_none());
        for args in [
            json!({"pages":["# Summary"],"placement":"after","page":3}),
            json!({"pages":["# Summary"],"placement":"end","path":"another.pdf"}),
            json!({"pages":["  "],"placement":"start"}),
        ] {
            assert!(
                propose(&make_call(args), &ids, true, &mut proposal).value["error"].is_string()
            );
            assert!(proposal.is_none());
        }
        assert_eq!(
            propose(&call, &ids, true, &mut proposal).value["status"],
            "awaiting_user_review"
        );
        let proposal_json = json!(&proposal);
        assert_eq!(proposal_json["pages"].as_array().unwrap().len(), 2);
        assert_eq!(
            proposal_json["position"],
            json!({"kind":"after","page_id":ids[1]})
        );
        assert!(propose(&call, &ids, true, &mut proposal).value["error"].is_string());
    }
    #[tokio::test]
    async fn tools_only_read_the_frozen_selected_pdf_and_never_accept_paths() {
        let worker = Worker::spawn(None).unwrap();
        let fixture =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests/fixtures/A.pdf");
        let document = worker
            .request(Request::Open {
                path: fixture,
                password: None,
            })
            .unwrap();
        let id = serde_json::from_value(document["id"].clone()).unwrap();
        let page = serde_json::from_value(document["pages"][1]["id"].clone()).unwrap();
        let snapshot = worker
            .request(Request::AiSnapshot {
                document_id: id,
                page_ids: Some(vec![page]),
            })
            .unwrap();
        worker.request(Request::Close { document_id: id }).unwrap();
        let call = |name: &str, arguments: Value| Call {
            id: "call".into(),
            name: name.into(),
            arguments,
        };
        let info = execute(worker.clone(), &snapshot, &call("get_pdf_info", json!({}))).await;
        assert_eq!(info.value["page_count"], 1);
        let text = execute(
            worker.clone(),
            &snapshot,
            &call("read_pdf_page", json!({"page":1})),
        )
        .await;
        assert!(text.value["text"].as_str().unwrap().contains("A2"));
        assert!(!text.value["text"].as_str().unwrap().contains("A1"));
        let found = execute(
            worker.clone(),
            &snapshot,
            &call("search_pdf", json!({"query":"A2"})),
        )
        .await;
        assert_eq!(found.value["matches"][0]["page"], 1);
        let image = execute(
            worker.clone(),
            &snapshot,
            &call("view_pdf_page", json!({"page":1})),
        )
        .await;
        assert!(image.image.unwrap().starts_with("data:image/jpeg;base64,"));
        for (name, args) in [
            ("read_pdf_page", json!({"page":2})),
            ("read_pdf_page", json!({"page":1,"document_id":"other"})),
            ("search_pdf", json!({"query":"A2","input":"/private/file"})),
            ("write_file", json!({})),
        ] {
            assert!(
                execute(worker.clone(), &snapshot, &call(name, args))
                    .await
                    .value
                    .get("error")
                    .is_some()
            );
        }
    }
    #[test]
    fn every_protocol_has_pdf_tools_and_preserves_tool_images() {
        for provider in [
            Provider::Openai,
            Provider::Anthropic,
            Provider::Gemini,
            Provider::Compatible,
        ] {
            let definitions = definitions(provider).to_string();
            for name in [
                "get_pdf_info",
                "read_pdf_page",
                "search_pdf",
                "view_pdf_page",
                PROPOSE_PAGES,
            ] {
                assert!(definitions.contains(name));
            }
            assert!(!definitions.contains("file_path"));
            let mut body = super::super::payload(
                provider,
                "model",
                "pdf",
                &[super::super::Message {
                    role: "user".into(),
                    text: "question".into(),
                }],
            );
            let assistant = match provider {
                Provider::Compatible => {
                    json!({"role":"assistant","tool_calls":[{"id":"tool","type":"function","function":{"name":"view_pdf_page","arguments":"{\"page\":1}"}}]})
                }
                _ => json!([]),
            };
            append_results(
                provider,
                &mut body,
                assistant,
                vec![(
                    Call {
                        id: "tool".into(),
                        name: "view_pdf_page".into(),
                        arguments: json!({"page":1}),
                    },
                    ResultData {
                        value: json!({"page":1}),
                        image: Some("data:image/jpeg;base64,dGVzdA==".into()),
                    },
                )],
            );
            assert!(body.to_string().contains("dGVzdA=="));
        }
    }
}
