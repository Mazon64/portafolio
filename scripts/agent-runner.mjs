#!/usr/bin/env node
// Task runner for the portfolio's admin panel. It runs on the owner's computer,
// picks up the tasks queued with "Send to my assistant" and solves each one with
// Claude Code or Codex, signed in with the owner's own subscription. Credentials
// for those tools never leave this computer; the portfolio only sees the drafts
// the agent saves through its MCP endpoint.
//
//   node scripts/agent-runner.mjs setup --site https://your-site --token pfm_...
//   node scripts/agent-runner.mjs                 # keep running, uses every engine found
//   node scripts/agent-runner.mjs --engine claude # only Claude Code
//   node scripts/agent-runner.mjs --once          # one task (or none) and exit
//
// PORTAFOLIO_SITE and PORTAFOLIO_TOKEN override the saved configuration.
// AGENT_CLAUDE_BIN and AGENT_CODEX_BIN point at the executables if they are not on PATH.

import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { join } from "node:path";

const version = "1";
const configPath = join(homedir(), ".portafolio-agent.json");
const pollMs = 20_000;
const heartbeatMs = 2 * 60_000;
const taskTimeoutMs = 30 * 60_000;
const windows = process.platform === "win32";

const binaries = {
  claude: process.env.AGENT_CLAUDE_BIN || "claude",
  codex: process.env.AGENT_CODEX_BIN || "codex",
};

function log(message) {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith("--")) args._.push(value);
    else if (value === "--once") args.once = true;
    else args[value.slice(2)] = argv[(index += 1)];
  }
  return args;
}

function readConfig() {
  const saved = existsSync(configPath) ? JSON.parse(readFileSync(configPath, "utf8")) : {};
  const site = (process.env.PORTAFOLIO_SITE || saved.site || "").replace(/\/+$/, "");
  const token = process.env.PORTAFOLIO_TOKEN || saved.token || "";
  return { site, token };
}

function setup(args) {
  const site = String(args.site || "").replace(/\/+$/, "");
  const token = String(args.token || "");
  if (!/^https?:\/\/[^/]+/.test(site) || !token.startsWith("pfm_")) {
    console.error("Usage: node scripts/agent-runner.mjs setup --site https://your-site --token pfm_...");
    process.exit(1);
  }
  writeFileSync(configPath, JSON.stringify({ site, token }, null, 2), { mode: 0o600 });
  try {
    chmodSync(configPath, 0o600);
  } catch {
    // Windows keeps the file in the user's profile, which other users cannot read.
  }
  log(`Saved in ${configPath}. Start it with: node scripts/agent-runner.mjs`);
}

// Windows needs cmd.exe to start npm shims (.cmd). Inside double quotes cmd.exe reads
// everything literally except a quote, %VAR% and line breaks, and a trailing backslash
// would escape the closing quote. No value here needs those (they are fixed flags, the
// site address and temporary paths, never task text), so such a value is refused
// instead of escaped.
function commandLine(command, args) {
  if (!windows) return { command, args, shell: false };
  const quote = (value) => {
    if (/["%\r\n]/.test(value) || value.endsWith("\\")) throw new Error(`Cannot pass this value to cmd.exe: ${value}`);
    return /[\s&|<>^(),;=!]/.test(value) ? `"${value}"` : value;
  };
  return { command: [command, ...args].map(quote).join(" "), args: [], shell: true };
}

const engineNames = { claude: "Claude Code", codex: "Codex" };
const signInCommands = { claude: ["auth", "status"], codex: ["login", "status"] };
const setupHelp = {
  claude: "npm install -g @anthropic-ai/claude-code, then sign in: claude",
  codex: "npm install -g @openai/codex, then sign in: codex login",
};

function run(engine, args) {
  const spec = commandLine(binaries[engine], args);
  const result = spawnSync(spec.command, spec.args, { shell: spec.shell, encoding: "utf8", timeout: 30_000 });
  return { ok: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

// Null when the engine can take tasks; otherwise what the owner has to do first.
function checkEngine(engine) {
  const version = run(engine, ["--version"]);
  if (!version.ok && /native binary not installed/i.test(version.output)) {
    // npm 12 skips install scripts, which leaves Claude Code without its program.
    return `${engineNames[engine]} is installed but not set up. Run: node "$(npm root -g)/@anthropic-ai/claude-code/install.cjs"`;
  }
  if (!version.ok) return `${engineNames[engine]} was not found. Install it: ${setupHelp[engine]}`;
  if (!run(engine, signInCommands[engine]).ok) {
    return `${engineNames[engine]} is not signed in. Run "${engine === "claude" ? "claude" : "codex login"}" once and sign in with your subscription.`;
  }
  return null;
}

async function callTool(config, name, input) {
  const response = await fetch(`${config.site}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${config.token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: input } }),
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 401) throw new Error("The token was rejected. Create a new one in Settings → Assistants and run setup again.");
  if (response.status === 404) throw new Error("The assistants module is off on the site. Turn it on in Settings → Modules.");
  if (!response.ok) throw new Error(`The site answered ${response.status}.`);
  const body = await response.json();
  if (body.error) throw new Error(body.error.message);
  if (body.result?.isError) throw new Error(body.result.content?.[0]?.text ?? "Tool error");
  return body.result?.structuredContent ?? {};
}

function engineCommand(engine, config, workdir) {
  const url = `${config.site}/api/mcp`;
  if (engine === "claude") {
    const mcpConfig = join(workdir, "mcp.json");
    writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { portafolio: { type: "http", url, headers: { Authorization: `Bearer ${config.token}` } } } }), { mode: 0o600 });
    return {
      args: [
        "-p",
        "--output-format", "json",
        "--mcp-config", mcpConfig,
        "--strict-mcp-config",
        // Only the portfolio's tools and web research: no shell, no file edits.
        "--tools", "WebSearch,WebFetch",
        "--permission-mode", "dontAsk",
        "--max-turns", "80",
        "--no-session-persistence",
        "--allowedTools", "mcp__portafolio", "WebSearch", "WebFetch",
      ],
      env: {},
    };
  }
  return {
    args: [
      "exec",
      "--skip-git-repo-check",
      "--sandbox", "read-only",
      "-c", `mcp_servers.portafolio.url=${url}`,
      "-c", "mcp_servers.portafolio.bearer_token_env_var=PORTAFOLIO_TOKEN",
      "-c", "mcp_servers.portafolio.default_tools_approval_mode=approve",
      "-c", "mcp_servers.portafolio.tool_timeout_sec=120",
      "-",
    ],
    env: { PORTAFOLIO_TOKEN: config.token },
  };
}

function lastLine(text) {
  return text.trim().split(/\r?\n/).filter(Boolean).at(-1)?.slice(0, 300) ?? "";
}

// Why the agent stopped without completing, in words the owner can act on.
function failureReason(engine, code, stdout, stderr) {
  if (engine === "claude") {
    try {
      const result = JSON.parse(stdout);
      if (result.subtype === "error_max_turns") return "Claude Code alcanzó el límite de pasos sin terminar.";
      if (result.is_error && typeof result.result === "string") return `Claude Code: ${result.result.slice(0, 300)}`;
    } catch {
      // Not JSON: fall through to stderr.
    }
  }
  const detail = lastLine(stderr) || lastLine(stdout);
  return `${engine === "claude" ? "Claude Code" : "Codex"} terminó sin completar la tarea (código ${code})${detail ? `: ${detail}` : "."}`;
}

let current = null;

async function runTask(config, task) {
  const workdir = mkdtempSync(join(tmpdir(), "portafolio-agent-"));
  const { args, env } = engineCommand(task.engine, config, workdir);
  let spec;
  try {
    spec = commandLine(binaries[task.engine], args);
  } catch (error) {
    rmSync(workdir, { recursive: true, force: true });
    await callTool(config, "fail_agent_task", { taskId: task.id, reason: `No se pudo iniciar el agente: ${error.message}` });
    throw error;
  }
  log(`Task ${task.id} (${task.kind}) with ${task.engine}…`);
  const child = spawn(spec.command, spec.args, { cwd: workdir, shell: spec.shell, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  current = { task, child };
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout = (stdout + chunk).slice(-200_000); });
  child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-20_000); });
  child.stdin.end(task.prompt);

  const heartbeat = setInterval(() => callTool(config, "report_task_progress", { taskId: task.id }).catch(() => undefined), heartbeatMs);
  const timeout = setTimeout(() => child.kill(), taskTimeoutMs);
  const code = await new Promise((resolve) => {
    child.on("error", (error) => { stderr += String(error); resolve(-1); });
    child.on("close", resolve);
  });
  clearInterval(heartbeat);
  clearTimeout(timeout);
  current = null;
  rmSync(workdir, { recursive: true, force: true });

  // The agent completes the task itself; if it did not, record why. A finished task
  // answers "not_running" and is left as it is.
  const reason = failureReason(task.engine, code, stdout, stderr);
  const result = await callTool(config, "fail_agent_task", { taskId: task.id, reason }).catch(() => ({}));
  log(result.saved ? `Task ${task.id} did not finish: ${reason}` : `Task ${task.id} finished.`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args._[0] === "setup") return setup(args);

  const config = readConfig();
  if (!config.site || !config.token) {
    console.error("Run setup first: node scripts/agent-runner.mjs setup --site https://your-site --token pfm_...");
    process.exit(1);
  }
  const wanted = args.engine && args.engine !== "auto" ? [args.engine] : ["claude", "codex"];
  const problems = new Map(wanted.filter((engine) => engine in binaries).map((engine) => [engine, checkEngine(engine)]));
  const engines = [...problems].filter(([, problem]) => !problem).map(([engine]) => engine);
  for (const problem of problems.values()) if (problem) console.error(problem);
  if (!engines.length) {
    console.error("No engine can take tasks yet. Fix the above and start the runner again.");
    process.exit(1);
  }
  const runner = (args.name || hostname()).slice(0, 80);
  log(`Connected to ${config.site} as "${runner}" with ${engines.join(" and ")}. Waiting for tasks (Ctrl+C to stop).`);

  process.on("SIGINT", async () => {
    if (current) {
      current.child.kill();
      await callTool(config, "fail_agent_task", { taskId: current.task.id, reason: "Se detuvo el programa de tareas." }).catch(() => undefined);
    }
    process.exit(0);
  });

  let delay = pollMs;
  for (;;) {
    try {
      const { task } = await callTool(config, "next_agent_task", { runner, engines, version });
      delay = pollMs;
      if (task) await runTask(config, task);
      if (args.once) return;
      if (task) continue;
    } catch (error) {
      log(error instanceof Error ? error.message : String(error));
      if (args.once) process.exit(1);
      delay = Math.min(delay * 2, 5 * 60_000);
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

await main();
