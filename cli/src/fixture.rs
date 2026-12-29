//! A loopback-only simulated Messages endpoint for a credential-free, real CLI dry run.
//! No forwarding code and no access to a Claude account.
use crate::{
    Result, claude, files,
    generation::Generation,
    transport::{self, Endpoint},
};
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::TcpStream,
    sync::{Arc, Mutex},
};

pub const PAGE: &str = include_str!("fixture.html");
#[derive(Default)]
pub struct Receipt {
    pub requests: usize,
    pub failed: bool,
}

pub struct Fixture {
    pub key: String,
    pub endpoint: Endpoint,
    pub receipt: Arc<Mutex<Receipt>>,
}

impl Fixture {
    pub fn start(
        prompt: &str,
        treatment: bool,
        name: &str,
        generation: Generation,
    ) -> Result<Self> {
        let name = name.to_owned();
        let key = format!("diffed-fixture-{}", files::nonce()?);
        let secret = key.clone();
        let prompt = prompt.to_owned();
        let receipt = Arc::new(Mutex::new(Receipt::default()));
        let log = receipt.clone();
        let endpoint = Endpoint::new(move |mut socket| {
            let Ok(mut record) = log.lock() else { return };
            let req = read_request(&mut socket, &secret);
            let n = record.requests + 1;
            if let Ok(body) = req
                && verify(&body, &prompt, treatment, n, &name, generation)
            {
                record.requests = n;
                let answer = reply(treatment && n == 1, n == 2, &name, generation);
                let headers = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
                    answer.len()
                );
                if socket
                    .write_all(headers.as_bytes())
                    .and_then(|_| socket.write_all(answer.as_bytes()))
                    .is_ok()
                {
                    return;
                }
            }
            record.failed = true;
            let _ = socket.write_all(
                b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",
            );
        })?;
        Ok(Self {
            key,
            endpoint,
            receipt,
        })
    }
}

fn read_request(stream: &mut TcpStream, key: &str) -> Result<Value> {
    const BAD: &str = "Invalid fixture request";
    let raw = transport::header(stream).map_err(|_| BAD)?;
    let mut lines = raw.lines();
    let request = lines
        .next()
        .ok_or(BAD)?
        .split_whitespace()
        .collect::<Vec<_>>();
    if request.len() != 3
        || request[0] != "POST"
        || request[1].split('?').next() != Some("/v1/messages")
    {
        return Err(BAD);
    }
    let mut valid = false;
    let mut length = 0;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            match k.to_ascii_lowercase().as_str() {
                "x-api-key" => valid = v.trim() == key,
                "content-length" => length = v.trim().parse::<usize>().map_err(|_| BAD)?,
                _ => (),
            }
        }
    }
    if !valid || !(1..=1024 * 1024).contains(&length) {
        return Err(BAD);
    }
    let mut body = vec![0; length];
    stream.read_exact(&mut body).map_err(|_| BAD)?;
    serde_json::from_slice(&body).map_err(|_| BAD)
}

fn contains_block(content: &Value, expected: &str) -> bool {
    content == expected
        || content.as_array().is_some_and(|a| {
            a.iter()
                .any(|b| b["type"] == "text" && b["text"] == expected)
        })
}

fn verify(
    body: &Value,
    prompt: &str,
    treatment: bool,
    n: usize,
    name: &str,
    generation: Generation,
) -> bool {
    let Some(messages) = body["messages"].as_array() else {
        return false;
    };
    let text = messages
        .iter()
        .skip(1)
        .map(|m| m["content"].to_string())
        .collect::<String>();
    let system = body["system"].to_string();
    let expanded = text.contains("Base directory for this skill: ");
    let tools = &body["tools"];
    body["model"] == generation.model
        && body["stream"] == true
        && n <= 1 + usize::from(treatment)
        && messages.len() == if n == 1 { 1 } else { 3 }
        && body["max_tokens"]
            .as_u64()
            .is_some_and(|x| x > 0 && x == generation.max_output_tokens)
        && !system.contains("Base directory for this skill: ")
        && tools
            .as_array()
            .is_some_and(|a| a.len() == 1 && a[0]["name"] == "Skill" && a[0]["type"].is_null())
        && body["messages"][0]["role"] == "user"
        && contains_block(&body["messages"][0]["content"], prompt)
        && system.contains(&generation.system())
        && system.contains(&claude::intervention(name)) == treatment
        && expanded == (treatment && n == 2)
}

fn reply(invoke: bool, progress: bool, name: &str, generation: Generation) -> String {
    let (block, delta, reason) = if invoke {
        (
            json!({"type":"tool_use","name":"Skill","id":"toolu_fixture","input":{}}),
            json!({"type":"input_json_delta","partial_json":json!({"skill":name}).to_string()}),
            "tool_use",
        )
    } else {
        (
            json!({"type":"text","text":""}),
            json!({"type":"text_delta","text":PAGE.trim()}),
            "end_turn",
        )
    };
    let mut events = vec![
        json!({"type":"message_start","message":{"id":if invoke {"msg_call"}else{"msg_page"},"role":"assistant","type":"message",
            "model":generation.model,"content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":50,"output_tokens":1,
            "cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}),
        json!({"type":"content_block_start","index":0,"content_block":block}),
        json!({"type":"content_block_delta","index":0,"delta":delta}),
        json!({"type":"content_block_stop","index":0}),
        json!({"type":"message_delta","delta":{"stop_reason":reason,"stop_sequence":null},"usage":{"output_tokens":100}}),
        json!({"type":"message_stop"}),
    ];
    if progress {
        // Simulate a progress-only frame before the final treatment response.
        for e in &mut events[1..=3] {
            e["index"] = json!(1);
        }
        events.splice(1..1,[
            json!({"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}),
            json!({"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"","estimated_tokens":12}}),
            json!({"type":"content_block_stop","index":0}),
        ]);
    }
    events
        .iter()
        .map(|e| format!("event: {}\ndata: {e}\n\n", e["type"].as_str().unwrap()))
        .collect()
}
