FROM rust:1-slim

RUN rustup target add wasm32-unknown-unknown

WORKDIR /workspace
