//! Collect tool calls while streaming visible text; never display hidden reasoning.
use super::{Provider, Value, json, tools::Call};
use std::collections::BTreeMap;
#[derive(Default)]
pub struct Collector {
    output: Vec<Value>,
    blocks: BTreeMap<usize, Value>,
    args: BTreeMap<usize, String>,
    compatible: BTreeMap<usize, Value>,
}
impl Collector {
    pub fn observe(&mut self, provider: Provider, event: &Value) -> Result<(), String> {
        match provider {
            Provider::Openai => {
                if event["type"] == "response.output_item.done" {
                    self.output.push(event["item"].clone());
                }
                if event["type"] == "response.completed"
                    && let Some(output) = event["response"]["output"].as_array()
                {
                    self.output = output.clone();
                }
            }
            Provider::Anthropic => {
                let index = event["index"].as_u64().unwrap_or(0) as usize;
                if index > 64 {
                    return Err("Too many response blocks".into());
                }
                if event["type"] == "content_block_start" {
                    self.blocks.insert(index, event["content_block"].clone());
                }
                if event["type"] == "content_block_delta"
                    && let Some(block) = self.blocks.get_mut(&index)
                {
                    let delta = &event["delta"];
                    match delta["type"].as_str().unwrap_or("") {
                        "input_json_delta" => self
                            .args
                            .entry(index)
                            .or_default()
                            .push_str(delta["partial_json"].as_str().unwrap_or("")),
                        "text_delta" | "thinking_delta" | "signature_delta" => {
                            let key = match delta["type"].as_str().unwrap() {
                                "text_delta" => "text",
                                "thinking_delta" => "thinking",
                                _ => "signature",
                            };
                            let mut text = block[key].as_str().unwrap_or("").to_string();
                            text.push_str(delta[key].as_str().unwrap_or(""));
                            block[key] = json!(text);
                        }
                        _ => (),
                    }
                }
            }
            Provider::Gemini => {
                if let Some(parts) = event["candidates"][0]["content"]["parts"].as_array() {
                    self.output.extend(parts.iter().cloned());
                }
            }
            Provider::Compatible => {
                if let Some(calls) = event["choices"][0]["delta"]["tool_calls"].as_array() {
                    for call in calls {
                        let index = call["index"].as_u64().unwrap_or(0) as usize;
                        if index >= 4 {
                            return Err("The model requested too many PDF tools at once".into());
                        }
                        let entry=self.compatible.entry(index).or_insert_with(||json!({"id":"","type":"function","function":{"name":"","arguments":""}}));
                        for (target, fragment) in [
                            ("id", call["id"].as_str()),
                            ("name", call["function"]["name"].as_str()),
                            ("arguments", call["function"]["arguments"].as_str()),
                        ] {
                            if let Some(fragment) = fragment {
                                let value = if target == "id" {
                                    &mut entry[target]
                                } else {
                                    &mut entry["function"][target]
                                };
                                let mut text = value.as_str().unwrap_or("").to_string();
                                text.push_str(fragment);
                                *value = json!(text);
                            }
                        }
                    }
                }
            }
        }
        Ok(())
    }
    pub fn finish(mut self, provider: Provider, text: &str) -> Result<(Value, Vec<Call>), String> {
        let mut calls = Vec::new();
        let parse = |raw: &Value| -> Result<Value, String> {
            if raw.is_null() {
                return Ok(json!({}));
            }
            if let Some(text) = raw.as_str() {
                if text.is_empty() {
                    return Ok(json!({}));
                }
                if text.len() > 32 * 1024 {
                    return Err("PDF tool arguments exceed the limit".into());
                }
                serde_json::from_str(text)
                    .map_err(|_| "The model returned invalid PDF tool arguments".into())
            } else if raw.is_object() && raw.to_string().len() <= 32 * 1024 {
                Ok(raw.clone())
            } else {
                Err("The model returned invalid PDF tool arguments".into())
            }
        };
        let assistant = match provider {
            Provider::Openai => {
                for item in &self.output {
                    if item["type"] == "function_call" {
                        calls.push(Call {
                            id: item["call_id"].as_str().unwrap_or("").into(),
                            name: item["name"].as_str().unwrap_or("").into(),
                            arguments: parse(&item["arguments"])?,
                        });
                    }
                }
                json!(self.output)
            }
            Provider::Anthropic => {
                for (index, raw) in self.args {
                    if let Some(block) = self.blocks.get_mut(&index) {
                        block["input"] = parse(&json!(raw))?;
                    }
                }
                let blocks = self.blocks.into_values().collect::<Vec<_>>();
                for block in &blocks {
                    if block["type"] == "tool_use" {
                        calls.push(Call {
                            id: block["id"].as_str().unwrap_or("").into(),
                            name: block["name"].as_str().unwrap_or("").into(),
                            arguments: parse(&block["input"])?,
                        });
                    }
                }
                json!(blocks)
            }
            Provider::Gemini => {
                for part in &self.output {
                    if let Some(call) = part.get("functionCall") {
                        calls.push(Call {
                            id: call["id"].as_str().unwrap_or("").into(),
                            name: call["name"].as_str().unwrap_or("").into(),
                            arguments: parse(&call["args"])?,
                        });
                    }
                }
                json!(self.output)
            }
            Provider::Compatible => {
                let raw = self.compatible.into_values().collect::<Vec<_>>();
                for call in &raw {
                    calls.push(Call {
                        id: call["id"].as_str().unwrap_or("").into(),
                        name: call["function"]["name"].as_str().unwrap_or("").into(),
                        arguments: parse(&call["function"]["arguments"])?,
                    });
                }
                json!({"role":"assistant","content":if text.is_empty(){Value::Null}else{json!(text)},"tool_calls":raw})
            }
        };
        if calls.len() > 4
            || calls.iter().any(|c| {
                c.name.is_empty()
                    || c.name.len() > 64
                    || c.id.len() > 256
                    || (provider != Provider::Gemini && c.id.is_empty())
            })
        {
            return Err("The model returned invalid or too many PDF tool calls".into());
        }
        Ok((assistant, calls))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tool_streams_preserve_ids_arguments_and_reasoning_signatures() {
        let scenarios = [
            (
                Provider::Openai,
                vec![
                    json!({"type":"response.output_item.done","item":{"type":"function_call","call_id":"read-1","name":"read_pdf_page","arguments":"{\"page\":1}"}}),
                    json!({"type":"response.completed","response":{"output":[{"type":"reasoning","encrypted_content":"opaque"},{"type":"function_call","call_id":"read-1","name":"read_pdf_page","arguments":"{\"page\":1}"}]}}),
                ],
            ),
            (
                Provider::Anthropic,
                vec![
                    json!({"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}),
                    json!({"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"hidden"}}),
                    json!({"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"opaque"}}),
                    json!({"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"read-1","name":"read_pdf_page","input":{}}}),
                    json!({"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\"page\":"}}),
                    json!({"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"1}"}}),
                ],
            ),
            (
                Provider::Gemini,
                vec![
                    json!({"candidates":[{"content":{"parts":[{"functionCall":{"id":"read-1","name":"read_pdf_page","args":{"page":1}},"thoughtSignature":"opaque"}]}}]}),
                ],
            ),
            (
                Provider::Compatible,
                vec![
                    json!({"choices":[{"delta":{"tool_calls":[{"index":0,"id":"read-1","function":{"name":"read_pdf_page","arguments":"{\"page\":"}}]}}]}),
                    json!({"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"1}"}}]}}]}),
                ],
            ),
        ];
        for (provider, events) in scenarios {
            let mut collector = Collector::default();
            for event in events {
                collector.observe(provider, &event).unwrap();
            }
            let (assistant, calls) = collector.finish(provider, "").unwrap();
            assert_eq!(calls.len(), 1);
            assert_eq!(calls[0].id, "read-1");
            assert_eq!(calls[0].name, "read_pdf_page");
            assert_eq!(calls[0].arguments["page"], 1);
            if provider != Provider::Compatible {
                assert!(assistant.to_string().contains("opaque"));
            }
        }
    }
    #[test]
    fn malformed_and_oversized_calls_fail_without_echoing_arguments() {
        let mut collector = Collector::default();
        collector.observe(Provider::Openai,&json!({"type":"response.output_item.done","item":{"type":"function_call","call_id":"id","name":"search_pdf","arguments":"private invalid arguments"}})).unwrap();
        let error = collector.finish(Provider::Openai, "").unwrap_err();
        assert!(!error.contains("private"));
        let mut collector = Collector::default();
        assert!(
            collector
                .observe(
                    Provider::Compatible,
                    &json!({"choices":[{"delta":{"tool_calls":[{"index":999999999,"id":"id"}]}}]})
                )
                .is_err()
        );
    }
}
