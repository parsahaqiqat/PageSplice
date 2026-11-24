//! User-selected endpoints and endpoint-scoped credentials. Never store keys here.
use super::{Provider, vault_error};
use reqwest::Url;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::Write;
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Mutex, OnceLock},
};

#[derive(Clone, Serialize)]
pub struct Connection {
    pub base_url: String,
    pub default_base_url: String,
    pub key_optional: bool,
    pub account_url: Option<&'static str>,
    #[serde(skip)]
    pub credential_id: String,
}
impl Connection {
    pub fn new(provider: Provider, base: &str) -> Result<Self, String> {
        let base_url = normalize_base(base)?;
        let url = Url::parse(&base_url).map_err(|_| "Invalid base URL")?;
        // Keep old official-host entries usable; changed endpoints never inherit a key.
        let credential_id = if base_url == provider.base() {
            provider.id().to_string()
        } else {
            format!(
                "{}-{:x}",
                provider.id(),
                Sha256::digest(base_url.as_bytes())
            )
        };
        Ok(Self {
            base_url,
            default_base_url: provider.base().into(),
            credential_id,
            key_optional: provider == Provider::Compatible && loopback(&url),
            account_url: match provider {
                Provider::Openai => Some("https://platform.openai.com/api-keys"),
                Provider::Anthropic => Some("https://platform.claude.com/settings/keys"),
                Provider::Gemini => Some("https://aistudio.google.com/apikey"),
                Provider::Compatible => None,
            },
        })
    }
    pub fn entry(&self) -> Result<keyring::Entry, String> {
        keyring::Entry::new("app.pagesplice.ai", &self.credential_id).map_err(|_| vault_error())
    }
}
fn loopback(url: &Url) -> bool {
    match url.host() {
        Some(url::Host::Domain(host)) => host == "localhost",
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        _ => false,
    }
}
pub fn normalize_base(value: &str) -> Result<String, String> {
    if value.len() > 2048 || value.trim() != value || value.bytes().any(|b| b.is_ascii_control()) {
        return Err("Enter a valid API base URL".into());
    }
    let url = Url::parse(value)
        .map_err(|_| "Enter a complete API base URL, including https://".to_string())?;
    if url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("Base URLs cannot contain credentials, query parameters, or fragments.".into());
    }
    if url.scheme() != "https" && !(url.scheme() == "http" && loopback(&url)) {
        return Err("Use HTTPS, or HTTP with localhost/127.0.0.1 for a local model.".into());
    }
    Ok(url.as_str().trim_end_matches('/').to_string())
}
#[derive(Default)]
pub struct Connections {
    bases: Mutex<HashMap<Provider, String>>,
    path: OnceLock<PathBuf>,
}
impl Connections {
    pub fn initialize(&self, path: PathBuf) {
        if let Ok(meta) = std::fs::metadata(&path)
            && meta.len() <= 16 * 1024
            && let Ok(bytes) = std::fs::read(&path)
            && let Ok(bases) = serde_json::from_slice::<HashMap<Provider, String>>(&bytes)
        {
            *self.bases.lock().unwrap() = bases
                .into_iter()
                .filter_map(|(p, b)| Connection::new(p, &b).ok().map(|c| (p, c.base_url)))
                .collect();
        }
        let _ = self.path.set(path);
    }
    pub fn get(&self, provider: Provider) -> Connection {
        Connection::new(
            provider,
            self.bases
                .lock()
                .unwrap()
                .get(&provider)
                .map_or(provider.base(), String::as_str),
        )
        .expect("validated connection")
    }
    pub fn save(&self, provider: Provider, base: &str) -> Result<Connection, String> {
        let connection = Connection::new(provider, base)?;
        let path = self.path.get().ok_or("Provider settings are unavailable")?;
        let mut bases = self.bases.lock().unwrap();
        let mut next = bases.clone();
        next.insert(provider, connection.base_url.clone());
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|_| "Could not save provider settings")?;
        }
        let mut temporary =
            tempfile::NamedTempFile::new_in(path.parent().ok_or("Invalid settings path")?)
                .map_err(|_| "Could not save provider settings")?;
        temporary
            .write_all(
                &serde_json::to_vec(&next).map_err(|_| "Could not encode provider settings")?,
            )
            .map_err(|_| "Could not save provider settings")?;
        temporary
            .as_file()
            .sync_all()
            .map_err(|_| "Could not flush provider settings")?;
        temporary
            .persist(path)
            .map_err(|_| "Could not commit provider settings")?;
        *bases = next;
        Ok(connection)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn endpoints_survive_restart_and_replacement_without_credentials() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config/ai-endpoints.json");
        let connections = Connections::default();
        connections.initialize(path.clone());
        connections
            .save(Provider::Openai, "https://first.example/v1")
            .unwrap();
        let expected = connections
            .save(Provider::Openai, "https://second.example/v1/")
            .unwrap();
        connections
            .save(Provider::Compatible, "http://localhost:1234/v1")
            .unwrap();
        assert!(
            connections
                .save(Provider::Openai, "http://unsafe.example/v1")
                .is_err()
        );
        let restarted = Connections::default();
        restarted.initialize(path.clone());
        assert_eq!(restarted.get(Provider::Openai).base_url, expected.base_url);
        assert_eq!(
            restarted.get(Provider::Openai).credential_id,
            expected.credential_id
        );
        assert_eq!(
            restarted.get(Provider::Anthropic).base_url,
            Provider::Anthropic.base()
        );
        assert!(restarted.get(Provider::Compatible).key_optional);
        let stored = std::fs::read_to_string(path).unwrap();
        assert!(!stored.contains("credential"));
        assert!(!stored.contains("first.example"));
    }
    #[test]
    fn endpoints_validate_and_credentials_never_cross_hosts_or_paths() {
        for bad in [
            "http://example.com/v1",
            "https://user:pass@example.com/v1",
            "https://example.com/?key=secret",
            "https://example.com/#x",
            "file:///tmp/local",
            "https://example.com\n",
        ] {
            assert!(normalize_base(bad).is_err(), "{bad}");
        }
        assert_eq!(
            normalize_base("https://api.openai.com/v1/").unwrap(),
            "https://api.openai.com/v1"
        );
        for good in [
            "http://localhost:11434/v1",
            "http://127.0.0.1:8000/v1",
            "http://[::1]:8000/v1",
            "https://gateway.example/api/v1",
        ] {
            assert!(normalize_base(good).is_ok());
        }
        let official = Connection::new(Provider::Openai, Provider::Openai.base()).unwrap();
        assert_eq!(official.credential_id, "openai");
        let other = Connection::new(Provider::Openai, "https://gateway.example/v1").unwrap();
        assert_ne!(official.credential_id, other.credential_id);
        let path = Connection::new(Provider::Openai, "https://gateway.example/another/v1").unwrap();
        assert_ne!(path.credential_id, other.credential_id);
        assert!(
            Connection::new(Provider::Compatible, "http://localhost:1234/v1")
                .unwrap()
                .key_optional
        );
        assert!(
            !Connection::new(Provider::Compatible, "https://gateway.example/v1")
                .unwrap()
                .key_optional
        );
    }
}
