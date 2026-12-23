//! Systems without capture by application.
use crate::{App, Mode, Shared};

pub fn supported() -> bool {
    false
}
pub fn list(_: Vec<u32>) -> Result<Vec<App>, String> {
    Err("not supported".into())
}
pub struct Engine;
impl Engine {
    pub fn new(_: Mode, _: Vec<String>, _: Vec<u32>) -> Result<Engine, String> {
        Err("not supported".into())
    }
    pub fn poll(&mut self) -> Result<Vec<String>, String> {
        Err("not supported".into())
    }
    pub fn buffers(&self) -> Vec<Shared> {
        Vec::new()
    }
}
