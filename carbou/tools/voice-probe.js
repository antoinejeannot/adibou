// Install with page.addInitScript({path: "tools/voice-probe.js"}) before navigation.
(() => {
  const events = window.oracleVoices = [];
  function record(kind, path) {
    const name = path.split(/[\\/]/).pop().toUpperCase();
    const frame = window.oracleFrame ?? null;
    events.push({ kind, frame, name, path });
    console.log(kind, frame, name);
  }

  if (location.pathname.endsWith("/boxedwine.html")) {
    document.addEventListener("load", event => {
      if (!event.target.src?.endsWith("/boxedwine-shell.js")) return;
      const params = window.getEmulatorParams;
      window.getEmulatorParams = () => ["-env", "WINEDEBUG=fixme-all,+file", ...params()];
      const pending = new Map();
      for (const key of ["print", "printErr"]) {
        const print = Module[key];
        Module[key] = function (line, ...rest) {
          if (!String(line).includes("trace:file:")) return print.call(this, line, ...rest);
          const call = /^([\da-f]+):trace:file:CreateFileW (.*)$/i.exec(line);
          if (!call) return;
          const [, thread, detail] = call;
          if (detail.startsWith('L"')) {
            pending.delete(thread);
            const file = /^L"([^"]+\.s8b)"\s/i.exec(detail);
            if (file) pending.set(thread, file[1].replaceAll("\\\\", "/"));
          } else if (pending.has(thread) && detail.startsWith("returning ")) {
            const handle = /^returning ([\da-f]+)$/i.exec(detail)?.[1];
            if (handle && !/^(?:f+|0+)$/i.test(handle)) record("S8B_OPEN", pending.get(thread));
            pending.delete(thread);
          }
        };
      }
    }, true);
  } else if (location.pathname.endsWith("/game.html")) {
    const fetch = window.fetch;
    window.fetch = function (resource, ...args) {
      const path = new URL(resource.url ?? resource, location.href).pathname;
      if (/\/gamedata\/.*\.s8b$/i.test(path)) record("S8B_REQUEST", path);
      return fetch.call(this, resource, ...args);
    };
    window.oracleHookVoice = prototype => {
      const voice = prototype.voice;
      prototype.voice = function (name, adibou = false) {
        record("AUDIO_VOICE", `${adibou ? "SOUNDS" : "SYNCHRO"}/${name}.S8B`);
        return voice.call(this, name, adibou);
      };
    };
  }
})();
