import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { SelectField } from "./SelectField";
import {
  errorText,
  keyStatus,
  connectionFor,
  type Connection,
  preferences,
  providers,
  type KeyStatus,
  type Provider,
} from "./aiClient";

export default function AiSettings() {
  const [provider, setProvider] = useState<Provider>(
    () => preferences().provider,
  );
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    setKey("");
    setConnection(null);
    setBaseUrl("");
    setStatus(null);
    setError("");
    setNotice("");
    Promise.all([keyStatus(provider), connectionFor(provider)])
      .then(([status, connection]) => {
        if (live) {
          setStatus(status);
          setConnection(connection);
          setBaseUrl(connection.base_url);
        }
      })
      .catch((e: unknown) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [provider]);
  async function saveEndpoint() {
    if (pending || !baseUrl.trim()) return;
    setPending(true);
    setError("");
    setNotice("");
    setKey("");
    try {
      const connection = await invoke<Connection>("ai_set_connection", {
        provider,
        baseUrl: baseUrl.trim(),
      });
      setConnection(connection);
      setBaseUrl(connection.base_url);
      setStatus(await keyStatus(provider));
      setNotice("Endpoint saved. Tokens stay separate for each URL.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      window.dispatchEvent(new Event("ai-key-changed"));
      setPending(false);
    }
  }
  async function store(remove = false) {
    if (pending || !connection || baseUrl.trim() !== connection.base_url)
      return;
    setPending(true);
    setError("");
    setNotice("");
    const entered = remove ? "" : key;
    setKey("");
    try {
      await invoke("ai_set_key", {
        provider,
        baseUrl: connection.base_url,
        key: entered,
        remember: remove ? false : remember,
      });
      setStatus(await keyStatus(provider));
      setNotice(
        remove
          ? "Token removed."
          : remember
            ? "Token saved securely."
            : "Token set for this session.",
      );
    } catch (e) {
      setError(errorText(e));
      if (remove) setStatus(await keyStatus(provider).catch(() => null));
    } finally {
      window.dispatchEvent(new Event("ai-key-changed"));
      setPending(false);
    }
  }
  return (
    <section className="ai-settings" aria-label="AI settings">
      <h3>AI providers</h3>
      <p className="fine-print">
        Optional. Your PDF is shared only when you send a question.
      </p>
      <SelectField
        label="AI provider"
        value={provider}
        options={providers}
        onChange={(value) => setProvider(value as Provider)}
        disabled={pending}
      />
      {provider === "compatible" && (
        <p className="fine-print">
          Remote or local. Use an OpenAI-compatible API and a model with tools.
        </p>
      )}
      <form
        className="ai-endpoint-form"
        onSubmit={(event) => {
          event.preventDefault();
          void saveEndpoint();
        }}
      >
        <label htmlFor="ai-base-url">Base URL</label>
        <input
          id="ai-base-url"
          type="url"
          value={baseUrl}
          onChange={(event) => {
            setBaseUrl(event.target.value);
            setKey("");
            setNotice("");
          }}
          disabled={pending || !connection}
          placeholder="https://api.example.com/v1"
          spellCheck={false}
          autoComplete="off"
          maxLength={2048}
        />
        <div className="ai-key-actions">
          <button
            type="button"
            className="button outlined small"
            disabled={pending || !connection}
            onClick={() => setBaseUrl(connection!.default_base_url)}
          >
            Default URL
          </button>
          <button
            type="submit"
            className="button outlined small"
            disabled={
              pending || !connection || baseUrl.trim() === connection.base_url
            }
          >
            Save endpoint
          </button>
        </div>
      </form>
      {connection && baseUrl.trim() !== connection.base_url && (
        <p className="fine-print">Save the endpoint before adding a token.</p>
      )}
      {connection?.key_optional && (
        <p className="fine-print">
          Local endpoint. A provider token is optional.
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void store();
        }}
      >
        <label htmlFor="ai-key">
          Provider token{" "}
          <span className="ai-key-status">
            {status?.configured
              ? status.remembered
                ? "Saved securely"
                : "This session"
              : "Not set"}
          </span>
        </label>
        <input
          id="ai-key"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder={
            status?.configured
              ? "Enter a replacement token"
              : "Paste your provider token"
          }
          disabled={pending}
        />
        <label className="ai-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
            disabled={pending}
          />
          Remember token in system keychain
        </label>
        {!remember && (
          <p className="fine-print">
            Session only. Any previously saved token stays in your keychain.
          </p>
        )}
        <div className="ai-key-actions">
          <button
            className="button outlined small"
            type="button"
            disabled={
              pending ||
              !status?.configured ||
              !connection ||
              baseUrl.trim() !== connection.base_url
            }
            onClick={() => void store(true)}
          >
            Remove token
          </button>
          <button
            className="button accent small"
            type="submit"
            disabled={
              pending ||
              !key.trim() ||
              !connection ||
              baseUrl.trim() !== connection.base_url
            }
          >
            {pending ? "Saving…" : "Save token"}
          </button>
        </div>
      </form>
      {error && (
        <p className="ai-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {connection?.account_url && (
        <button
          className="ai-provider-account"
          onClick={() =>
            void invoke("ai_provider_account", { provider }).catch(
              (e: unknown) => setError(errorText(e)),
            )
          }
        >
          Open {providers.find((p) => p.value === provider)?.label} account ↗
        </button>
      )}
      <p className="fine-print">
        Sign in at your provider to manage access. ChatGPT or Claude
        subscription sign-in does not connect these APIs.
      </p>
      <p className="fine-print">
        Requests go directly to your provider. API usage may cost money and
        follows its data policy.
      </p>
    </section>
  );
}
