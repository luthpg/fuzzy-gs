// Minimal WebAssembly global declarations for GAS V8 without pulling in full DOM lib
declare namespace WebAssembly {
  interface MemoryDescriptor {
    initial: number;
    maximum?: number;
    shared?: boolean;
  }

  class Memory {
    constructor(descriptor: MemoryDescriptor);
    readonly buffer: ArrayBuffer;
    grow(delta: number): number;
  }

  class Module {
    constructor(bytes: BufferSource);
  }

  type Exports = Record<string, unknown>;

  class Instance {
    constructor(module: Module, importObject?: Record<string, unknown>);
    readonly exports: Exports;
  }
}

declare function atob(data: string): string;
