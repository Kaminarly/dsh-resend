/* GENERATED FILE — do not edit by hand; built from src/resolve.js by scripts/build.mjs */

// src/resolve.js
import { foldSurface } from "@deepseek-ai/dsh-session-store";
import { isAppendSurfaceEvent } from "@deepseek-ai/dsh-session";
import { currentSessionMessageProjections } from "@deepseek-ai/dsh-session-format-catalog/message-projections";

// src/error-codes.js
var ERROR_CODES = Object.freeze([
  "bad-request",
  "session-not-found",
  "agent-unavailable",
  "agent-busy",
  "message-not-found",
  "message-pending",
  "target-shadowed",
  "not-user-message",
  "not-last-reply",
  "not-last-user-message",
  "not-assistant-message",
  "blank-text",
  "no-text",
  "internal"
]);
function assertCode(code) {
  if (!ERROR_CODES.includes(code)) {
    throw new TypeError(`dsh-resend: ${JSON.stringify(code)} is not one of the ${ERROR_CODES.length} result codes (spec \xA74.5)`);
  }
}
function refuse(code, detail) {
  assertCode(code);
  return { ok: false, error: detail === void 0 ? { code } : { code, detail } };
}

// src/resolve.js
import { asArray, describeError, logWarning } from "./host.js";
import { coveringRefusalCode, eventAtSeq, readCoveringLog, readFileMaxSeq } from "./log-read.js";
import { isCarrierIdFor, resendIdFor } from "./marker.js";
import { createHash } from "node:crypto";
function editPromptDigest(text) {
  return createHash("sha256").update(JSON.stringify(text)).digest("hex");
}
async function absentTargetCode(ctx, sessionId, targetSeq, lastCoveredSeq) {
  const file = await readFileMaxSeq(ctx, sessionId);
  const extent = file.status === "known" ? file.fileMaxSeq : lastCoveredSeq;
  if (extent === void 0) return "message-not-found";
  return targetSeq > extent ? "message-pending" : "message-not-found";
}
function sameSurface(left, right) {
  return left.length === right.length && left.every((seq, index) => seq === right[index]);
}
function lastAssistantSeq(log, nodes) {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const event = eventAtSeq(log, nodes[index]);
    if (event === void 0) return { status: "unreadable", seq: nodes[index] };
    if (event.type === "assistant/message") return { status: "found", seq: event.seq };
  }
  return { status: "absent" };
}
function regenerateTargetRefusal(log, nodes, targetSeq, restrict = true) {
  const target = eventAtSeq(log, targetSeq);
  if (target === void 0) return refuse("message-pending", "the target is no longer readable");
  if (target.type !== "assistant/message" || !isAppendSurfaceEvent(target)) {
    return refuse("not-assistant-message", `seq ${targetSeq} is not an append assistant reply`);
  }
  if (!nodes.includes(targetSeq)) return refuse("target-shadowed", "the target left the effective conversation");
  if (restrict !== false) {
    const last = lastAssistantSeq(log, nodes);
    if (last.status === "unreadable") return refuse("message-pending", `surface node ${last.seq} is unreadable`);
    if (last.seq !== targetSeq) return refuse("not-last-reply", `seq ${targetSeq} is not the last assistant reply`);
  }
}
function savedBoolean(ctx, name) {
  const fiber = ctx?.fiber;
  if (!fiber) return void 0;
  for (const config of [fiber.effectiveConfig, fiber.config]) {
    const value = config?.[name];
    if (value === void 0) continue;
    return typeof value === "object" && value !== null && typeof value.get === "function" ? value.get() : value;
  }
  return void 0;
}
function restrictRegenerate(ctx) {
  return savedBoolean(ctx, "restrictRegenerateToLastReply") !== false;
}
function isUserMessage(event) {
  return event?.type === "user/message" && isAppendSurfaceEvent(event) && event.data?.source?.kind === "user";
}
function restrictEdit(ctx) {
  return savedBoolean(ctx, "restrictEditToLastUserMessage") !== false;
}
function editTargetRefusal(log, nodes, targetSeq, restrict = true) {
  const target = eventAtSeq(log, targetSeq);
  if (target === void 0) return refuse("message-pending", "the target is no longer readable");
  if (!isUserMessage(target)) return refuse("not-user-message", "the target is not an append message sent by the user");
  if (!nodes.includes(targetSeq)) return refuse("target-shadowed", "the target left the effective conversation");
  if (restrict !== false) {
    for (let index = nodes.length - 1; index >= 0; index -= 1) {
      const event = eventAtSeq(log, nodes[index]);
      if (event === void 0) return refuse("message-pending", "the effective conversation is not fully readable");
      if (isUserMessage(event)) {
        if (event.seq !== targetSeq) return refuse("not-last-user-message", "the target is not the last user message");
        return;
      }
    }
    return refuse("not-last-user-message", "no effective user message was found");
  }
}
async function effectiveConversationEligibility(ctx, session) {
  const covering = await readCoveringLog(ctx, session.id);
  if (covering.status === "refused") return refuse(coveringRefusalCode(covering.reason), covering.detail);
  let fold;
  try {
    fold = foldSurface(covering.log, currentSessionMessageProjections);
  } catch {
    return refuse("message-pending", "the effective conversation could not be established");
  }
  if (!sameSurface(fold.nodes, asArray(session.surface.nodes))) return refuse("message-pending", "the effective conversation changed during the read");
  const assistantSeqs = fold.nodes.filter((seq) => {
    const event = eventAtSeq(covering.log, seq);
    return event?.type === "assistant/message" && isAppendSurfaceEvent(event);
  });
  const lastReplySeq = assistantSeqs.at(-1);
  const userSeqs = fold.nodes.filter((seq) => isUserMessage(eventAtSeq(covering.log, seq)));
  const lastUserSeq = userSeqs.at(-1);
  return { ok: true, value: {
    assistantSeqs,
    ...lastReplySeq === void 0 ? {} : { lastReplySeq },
    userSeqs,
    ...lastUserSeq === void 0 ? {} : { lastUserSeq }
  } };
}
function roundPrompt(log, nodes, targetSeq) {
  for (let index = nodes.indexOf(targetSeq) - 1; index >= 0; index -= 1) {
    const event = eventAtSeq(log, nodes[index]);
    if (event === void 0) return void 0;
    if (event.type !== "user/message") continue;
    if (!isAppendSurfaceEvent(event)) continue;
    if (event.data?.source?.kind !== "user") continue;
    return { seq: event.seq, index };
  }
  return void 0;
}
function promptText(event) {
  const blocks = asArray(event?.data?.content).filter((block) => block?.type === "text" && typeof block.text === "string");
  return blocks.length === 0 ? void 0 : blocks.map((block) => block.text).join("\n");
}
function logHoldsMessage(log, id) {
  return log.some((event) => event?.type === "user/message" && event?.data?.id === id);
}
function resendOnlyPlan(log, fold, request) {
  if (fold === void 0) return void 0;
  const { op, targetSeq } = request;
  const replacement = fold.replacements.find((candidate) => candidate.shadowedSeqs.includes(targetSeq));
  if (replacement === void 0) return void 0;
  const carrier = eventAtSeq(log, replacement.seq);
  const carrierId = carrier?.data?.id;
  if (carrier?.type !== "user/message" || !isCarrierIdFor(op, carrierId)) return void 0;
  if (logHoldsMessage(log, resendIdFor(carrierId))) return void 0;
  if (op === "edit" && targetSeq !== replacement.start) return void 0;
  if (op === "regenerate") {
    const recordedTarget = /-target-(\d+)$/.exec(carrierId);
    if (recordedTarget !== null) {
      if (Number(recordedTarget[1]) !== targetSeq) return void 0;
    } else {
      const original = foldSurface(log.filter((event) => event.seq < replacement.seq - 1), currentSessionMessageProjections);
      if (lastAssistantSeq(log, original.nodes).seq !== targetSeq) return void 0;
    }
  }
  let resendText;
  if (op === "edit") {
    resendText = request.text;
    if (typeof resendText !== "string") return refuse("bad-request", 'op "edit" requires text');
    if (resendText.trim() === "") return refuse("blank-text", "the edited text is empty or whitespace-only");
    const recordedPrompt = /-prompt-sha256-([a-f0-9]{64})$/.exec(carrierId);
    if (recordedPrompt !== null && recordedPrompt[1] !== editPromptDigest(resendText)) return void 0;
  } else {
    resendText = promptText(eventAtSeq(log, replacement.start));
    if (resendText === void 0) {
      return refuse("no-text", `the rewind at seq ${replacement.seq} was resolved from a prompt with no text block`);
    }
  }
  return {
    ok: true,
    value: {
      kind: "resend-only",
      op,
      targetSeq,
      carrierSeq: replacement.seq,
      resendMessageId: resendIdFor(carrierId),
      shadowedSeqs: [...replacement.shadowedSeqs],
      resendText
    }
  };
}
async function resolveTarget(ctx, request, liveSurfaceNodes) {
  const { sessionId, targetSeq, op } = request;
  const liveNodes = asArray(liveSurfaceNodes);
  if (op !== "edit" && op !== "regenerate") return refuse("bad-request", `unknown op ${JSON.stringify(op)}`);
  const covering = await readCoveringLog(ctx, sessionId);
  if (covering.status === "refused") {
    return refuse(coveringRefusalCode(covering.reason), covering.detail);
  }
  const log = covering.log;
  const target = eventAtSeq(log, targetSeq);
  if (target === void 0) {
    return refuse(await absentTargetCode(ctx, sessionId, targetSeq, covering.lastCoveredSeq), `seq ${targetSeq} is not in the covering read`);
  }
  let fold;
  try {
    fold = foldSurface(log, currentSessionMessageProjections);
  } catch (error) {
    logWarning(ctx, `the covering read of ${JSON.stringify(sessionId)} did not replay (${describeError(error)}); resolving against the live surface only`);
  }
  if (fold !== void 0 && !sameSurface(fold.nodes, liveNodes)) {
    return refuse("message-pending", `the covering read's surface disagrees with the live surface of ${JSON.stringify(sessionId)}`);
  }
  const coveredByCarrier = fold !== void 0 && fold.replacements.some((replacement) => replacement.shadowedSeqs.includes(targetSeq));
  if (op === "regenerate" && (target.type !== "assistant/message" || !isAppendSurfaceEvent(target))) {
    return refuse("not-assistant-message", `seq ${targetSeq} is not an append assistant reply`);
  }
  if (coveredByCarrier || !liveNodes.includes(targetSeq)) {
    if (coveredByCarrier) {
      const owed = resendOnlyPlan(log, fold, request);
      if (owed !== void 0) return owed;
    }
    return refuse("target-shadowed", coveredByCarrier ? `a carrier's range covers seq ${targetSeq}` : `seq ${targetSeq} is off the active surface`);
  }
  if (op === "edit" && !isUserMessage(target)) {
    return refuse("not-user-message", `seq ${targetSeq} is a ${String(target.type)}, not a user message`);
  }
  if (op === "regenerate") {
    const refusal = regenerateTargetRefusal(log, liveNodes, targetSeq, restrictRegenerate(ctx));
    if (refusal) return refusal;
  }
  if (op === "edit") {
    const refusal = editTargetRefusal(log, liveNodes, targetSeq, restrictEdit(ctx));
    if (refusal) return refusal;
  }
  let rangeStartSeq;
  let startIndex;
  let resendText;
  if (op === "edit") {
    rangeStartSeq = targetSeq;
    startIndex = liveNodes.indexOf(targetSeq);
    resendText = request.text;
    if (typeof resendText !== "string") return refuse("bad-request", 'op "edit" requires text');
    if (resendText.trim() === "") return refuse("blank-text", "the edited text is empty or whitespace-only");
  } else {
    const prompt = roundPrompt(log, liveNodes, targetSeq);
    const event = prompt === void 0 ? void 0 : eventAtSeq(log, prompt.seq);
    resendText = event === void 0 ? void 0 : promptText(event);
    if (prompt === void 0 || resendText === void 0) {
      return refuse("no-text", `no readable prompt text for the round containing seq ${targetSeq}`);
    }
    rangeStartSeq = prompt.seq;
    startIndex = prompt.index;
  }
  return {
    ok: true,
    value: {
      kind: "rewind",
      op,
      targetSeq,
      rangeStartSeq,
      endSeq: liveNodes[liveNodes.length - 1],
      shadowedSeqs: liveNodes.slice(startIndex),
      resendText
    }
  };
}
export {
  editPromptDigest,
  editTargetRefusal,
  effectiveConversationEligibility,
  lastAssistantSeq,
  regenerateTargetRefusal,
  resolveTarget,
  restrictEdit,
  restrictRegenerate
};
