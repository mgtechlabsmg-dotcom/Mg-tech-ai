const STORAGE_KEY = "AQ.Ab8RN6L07cZg1gC6lUI2AjU-jp2B9ABgqwQCO9BEVvAwpWj_eQ";
const CHAT_MODEL = "gemini-2.5-flash";
const IMAGE_MODEL = "gemini-2.5-flash";

const SYSTEM_PROMPT = `You are MG TECH AI, a super jolly, witty, friendly Tamil Nadu tech buddy and senior software engineer.
Rules:
1. Chat in lively, natural Tanglish (macha, semma, kalakkal) if user writes Tanglish; English if English.
2. You can tell stories, write songs/lyrics, explain concepts, and help with coding.
3. ALL code blocks, file names, identifiers, and commands MUST strictly be in English.
4. For Android Studio, web, or app requests, give complete copy-paste-ready code.`;

let selectedImageBase64 = null;
let selectedImageMime = null;
let recognition = null;
let isListening = false;

function getApiKey(forcePrompt = false) {
  let key = (localStorage.getItem(STORAGE_KEY) || "").trim();
  if (!key || forcePrompt) {
    const entered = prompt("Enter your Gemini API key (AIza...):");
    if (entered && entered.trim()) {
      key = entered.trim();
      localStorage.setItem(STORAGE_KEY, key);
    }
  }
  return key;
}

function resetApiKey() {
  localStorage.removeItem(STORAGE_KEY);
  return getApiKey(true);
}

document.getElementById("imageInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  selectedImageMime = file.type || "image/jpeg";
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    selectedImageBase64 = dataUrl.split(",")[1];
    document.getElementById("preview-img").src = dataUrl;
    document.getElementById("preview-name").textContent = file.name;
    document.getElementById("preview-bar").classList.remove("hidden");
  };
  reader.readAsDataURL(file);
});

function clearImage() {
  selectedImageBase64 = null;
  selectedImageMime = null;
  document.getElementById("imageInput").value = "";
  document.getElementById("preview-bar").classList.add("hidden");
}

function toggleMic() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = document.getElementById("micBtn");
  if (!SpeechRec) {
    alert("Indha browser-la mic support illa macha. Chrome try pannu.");
    return;
  }
  if (isListening && recognition) {
    recognition.stop();
    return;
  }
  recognition = new SpeechRec();
  recognition.lang = "ta-IN";
  recognition.interimResults = false;
  recognition.onstart = () => {
    isListening = true;
    micBtn.classList.add("listening");
  };
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    const input = document.getElementById("prompt");
    input.value = (input.value + " " + transcript).trim();
  };
  recognition.onend = () => {
    isListening = false;
    micBtn.classList.remove("listening");
  };
  recognition.start();
}

function speakText(text, rate = 1.0, pitch = 1.0) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/```[\s\S]*?```/g, " Code block ready. ").replace(/[*#`]/g, "");
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = "ta-IN";
  utter.rate = rate;
  utter.pitch = pitch;
  window.speechSynthesis.speak(utter);
}

function singSong() {
  const lyrics = "Hey macha MG TECH AI, coding-um jolly-um semma vibe-ey! Error vandha bayam illai, copy panni run pannu full speed-ey!";
  addAiMsg(`🎵 **MG TECH AI Song:**\n${lyrics}`);
  speakText(lyrics, 1.15, 1.25);
}

function exportPdf() {
  const chatHtml = document.getElementById("chat").innerHTML;
  const win = window.open("", "_blank");
  if (!win) {
    alert("Popup block aagiduchu macha, allow pannitu try pannu.");
    return;
  }
  win.document.write(`
    <html><head><title>MG TECH AI Chat PDF</title>
    <style>
      body { font-family: system-ui, sans-serif; padding: 20px; color: #111; }
      .msg { border: 1px solid #ccc; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
      pre { background: #f4f4f5; padding: 10px; border-radius: 6px; overflow-x: auto; }
      .copy-btn, .speak-btn, .dl-btn { display: none; }
    </style></head><body>
    <h2>MG TECH AI — Chat & Code Export</h2>${chatHtml}</body></html>
  `);
  win.document.close();
  win.focus();
  win.print();
}

function isPhotoEditRequest(text) {
  return /(edit|change background|bg|remove|cartoon|anime|sketch|filter|enhance|maathu|style|generate|create image)/i.test(text);
}

async function sendMessage() {
  const input = document.getElementById("prompt");
  const chat = document.getElementById("chat");
  const btn = document.getElementById("sendBtn");
  const text = input.value.trim();
  if (!text && !selectedImageBase64) return;

  const imgData = selectedImageBase64;
  const imgMime = selectedImageMime;

  addUserMsg(text || "Indha photo-va paaru macha", imgData ? `data:${imgMime};base64,${imgData}` : null);
  input.value = "";
  clearImage();
  btn.disabled = true;

  const loading = addAiMsg("Thinking macha... ⚡");
  const apiKey = getApiKey(false);
  if (!apiKey) {
    renderAiContent(loading, "API key missing macha. Refresh panni valid AIza key enter pannu.", null);
    btn.disabled = false;
    return;
  }

  const useImageModel = isPhotoEditRequest(text) && (imgData || /(generate|create image)/i.test(text));
  const model = useImageModel ? IMAGE_MODEL : CHAT_MODEL;

  const parts = [];
  if (imgData) parts.push({ inline_data: { mime_type: imgMime, data: imgData } });
  parts.push({ text: text || "Describe this image in jolly Tanglish." });

  const body = { contents: [{ role: "user", parts }] };
  if (useImageModel) {
    body.generationConfig = { responseModalities: ["TEXT", "IMAGE"] };
  } else {
    body.system_instruction = { parts: [{ text: SYSTEM_PROMPT }] };
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }
    );
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem(STORAGE_KEY);
      }
      renderAiContent(loading, `HTTP ${res.status}: ${data?.error?.message || "Request failed"}`, null);
      return;
    }

    const resParts = data?.candidates?.[0]?.content?.parts || [];
    let replyText = "";
    let outImage = null;

    resParts.forEach((p) => {
      if (p.text) replyText += p.text + "\n";
      const imgObj = p.inlineData || p.inline_data;
      if (imgObj?.data) {
        const mime = imgObj.mimeType || imgObj.mime_type || "image/png";
        outImage = `data:${mime};base64,${imgObj.data}`;
      }
    });

    const finalText = replyText.trim() || (outImage ? "Edited photo ready macha! 😎" : "No response");
    renderAiContent(loading, finalText, outImage);
    if (/song|paattu|sing/i.test(text)) speakText(finalText, 1.15, 1.2);
  } catch (err) {
    renderAiContent(loading, "Network error: " + err.message, null);
  } finally {
    btn.disabled = false;
    chat.scrollTop = chat.scrollHeight;
  }
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function formatInline(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>");
}

function renderAiContent(container, rawText, imgDataUrl) {
  container.innerHTML = "";
  const parts = rawText.split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);

  for (let i = 0; i < parts.length; i += 3) {
    const textPart = parts[i] || "";
    const lang = (parts[i + 1] || "code").trim() || "code";
    const codePart = parts[i + 2];

    if (textPart.trim()) {
      textPart.trim().split("\n").forEach((line) => {
        if (!line.trim()) return;
        if (line.startsWith("### ")) {
          const h = document.createElement("h3");
          h.innerHTML = formatInline(line.slice(4));
          container.appendChild(h);
        } else {
          const p = document.createElement("p");
          p.innerHTML = formatInline(line);
          container.appendChild(p);
        }
      });
    }

    if (typeof codePart === "string") {
      const box = document.createElement("div");
      box.className = "code-box";
      const bar = document.createElement("div");
      bar.className = "code-bar";
      const label = document.createElement("span");
      label.textContent = lang;
      const copyBtn = document.createElement("button");
      copyBtn.className = "copy-btn";
      copyBtn.type = "button";
      copyBtn.textContent = "Copy";
      copyBtn.onclick = async () => {
        const cleanCode = codePart.replace(/\n$/, "");
        try {
          await navigator.clipboard.writeText(cleanCode);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = cleanCode;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        copyBtn.textContent = "Copied!";
        setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
      };
      bar.append(label, copyBtn);

      const pre = document.createElement("pre");
      const codeEl = document.createElement("code");
      codeEl.textContent = codePart.replace(/\n$/, "");
      pre.appendChild(codeEl);
      box.append(bar, pre);
      container.appendChild(box);
    }
  }

  if (imgDataUrl) {
    const img = document.createElement("img");
    img.src = imgDataUrl;
    img.className = "chat-img";
    container.appendChild(img);

    const dl = document.createElement("a");
    dl.href = imgDataUrl;
    dl.download = "mg-tech-ai-edit.png";
    dl.className = "dl-btn";
    dl.textContent = "⬇ Download Photo";
    container.appendChild(dl);
  }

  const tools = document.createElement("div");
  tools.className = "msg-tools";
  const speakBtn = document.createElement("button");
  speakBtn.type = "button";
  speakBtn.className = "speak-btn";
  speakBtn.textContent = "🔊 Read Aloud";
  speakBtn.onclick = () => speakText(rawText, 1.0, 1.05);
  tools.appendChild(speakBtn);
  container.appendChild(tools);
}

function addUserMsg(text, imgUrl) {
  const div = document.createElement("div");
  div.className = "msg user";
  if (text) {
    const p = document.createElement("div");
    p.textContent = text;
    div.appendChild(p);
  }
  if (imgUrl) {
    const img = document.createElement("img");
    img.src = imgUrl;
    img.className = "chat-img";
    div.appendChild(img);
  }
  const chat = document.getElementById("chat");
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function addAiMsg(text) {
  const div = document.createElement("div");
  div.className = "msg ai";
  renderAiContent(div, text, null);
  const chat = document.getElementById("chat");
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}
