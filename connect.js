// 외부 AI(Claude·ChatGPT)가 옷장을 읽도록 허용하는 화면.
// Supabase 인증 서버가 /connect.html?authorization_id=… 로 보내면: 로그인 → 허용 → AI로 돌아가기.
// 로그인 토큰은 이 페이지의 메모리에만 두고 저장하지 않는다. sessionStorage에는 연결 번호와
// 로그인 확인용 값(PKCE)만 두고, 끝나면 지운다.
"use strict";

(() => {
  const SUPABASE_URL = "https://hfmoszzidbkpuxxyhaip.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_QzCBSE2BYfBPln4x13Duwg_MLUjFr1u"; // 앱에도 들어 있는 공개 키

  // 연결을 허용하는 곳. AI가 스스로 적어 낸 이름은 누구나 꾸밀 수 있어서, 돌아갈 주소로만 판단한다.
  const AI_BY_HOST = { "claude.ai": "Claude", "claude.com": "Claude", "chatgpt.com": "ChatGPT" };
  // 서버의 codi_only_app_accounts 훅이 새 계정 만들기를 막을 때 주는 말(supabase/migrations).
  const NO_ACCOUNT = "codi_no_account";
  const STORE = "codi-connect";

  const $ = (id) => document.getElementById(id);
  const here = location.origin + location.pathname;
  let token = null;
  let account = null; // 로그인한 이메일
  let request = null; // { id, name, host }

  // MARK: 저장(탭을 닫으면 사라짐)

  const store = {
    read() {
      try { return JSON.parse(sessionStorage.getItem(STORE)) ?? {}; } catch { return {}; }
    },
    write(values) {
      sessionStorage.setItem(STORE, JSON.stringify({ ...store.read(), ...values }));
    },
    clear() { sessionStorage.removeItem(STORE); },
  };

  // MARK: 화면

  function show(id) {
    for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id;
    document.querySelector(`#${id} h1`)?.scrollIntoView({ block: "nearest" });
  }

  function message(title, text) {
    $("message-title").textContent = title;
    $("message-text").textContent = text;
    show("message");
  }

  function expired() {
    store.clear();
    message("연결 시간이 지났어요", "쓰던 AI로 돌아가서 '오늘의 코디' 연결을 다시 눌러 주세요.");
  }

  function showLogin(error) {
    const name = store.read().hint;
    $("login-to").textContent = name ? `${name}에` : "AI에";
    $("login-error").textContent = error ?? "";
    $("login-error").hidden = !error;
    setBusy(false);
    show("login");
  }

  function showEmpty(email, canContinue) {
    $("empty-account").textContent = email ?? "";
    $("empty-account").hidden = !email;
    $("continue").hidden = !canContinue;
    show("empty");
  }

  function showAllow(email, count) {
    document.querySelector(".ai-name").textContent = request.name;
    $("allow-account").textContent = [email, `옷 ${count}벌`].filter(Boolean).join(" · ");
    $("allow-host").textContent = request.host;
    show("allow");
  }

  function setBusy(busy) {
    for (const b of document.querySelectorAll("button")) b.disabled = busy;
  }

  // MARK: 서버

  class ApiError extends Error {
    constructor(status, code) { super(code ?? `http_${status}`); this.status = status; }
  }

  async function api(path, { method = "GET", body, headers = {} } = {}) {
    const res = await fetch(SUPABASE_URL + path, {
      method,
      headers: {
        apikey: PUBLISHABLE_KEY,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* 본문이 JSON이 아님 */ }
    if (!res.ok) throw new ApiError(res.status, data?.error_code);
    return { data, res };
  }

  const base64url = (bytes) =>
    btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

  /** 연결을 허용한 곳의 주소인지 보고 이름을 돌려준다. 아니면 null. */
  function trusted(address) {
    let url;
    try { url = new URL(address); } catch { return null; }
    const name = Object.hasOwn(AI_BY_HOST, url.hostname) ? AI_BY_HOST[url.hostname] : null;
    return url.protocol === "https:" && !url.port && name ? { name, host: url.hostname } : null;
  }

  // MARK: 로그인

  async function login(provider) {
    setBusy(true);
    try {
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const query = new URLSearchParams({
        provider,
        redirect_to: here,
        code_challenge: base64url(new Uint8Array(digest)),
        code_challenge_method: "s256",
      });
      // 다른 계정을 고를 수 있게 Google은 계정 선택 화면을 늘 보여 준다.
      if (provider === "google") query.set("prompt", "select_account");
      const address = `${SUPABASE_URL}/auth/v1/authorize?${query}`;
      // 로그인 수단이 꺼져 있으면 서버가 오류 글자만 있는 화면을 보여 주므로, 넘어가기 전에 확인한다.
      const probe = await fetch(address, { redirect: "manual", cache: "no-store" });
      if (probe.type !== "opaqueredirect") throw new ApiError(probe.status);
      store.write({ verifier });
      location.assign(address);
    } catch (e) {
      showLogin(e instanceof ApiError
        ? `지금은 ${provider === "apple" ? "Apple" : "Google"} 로그인을 쓸 수 없어요. 다른 방법으로 해 주세요.`
        : "인터넷 연결을 확인하고 다시 해 주세요.");
    }
  }

  async function finishLogin(code) {
    const { verifier } = store.read();
    store.write({ verifier: undefined });
    if (!verifier) return showLogin();
    try {
      const { data } = await api("/auth/v1/token?grant_type=pkce", {
        method: "POST",
        body: { auth_code: code, code_verifier: verifier },
      });
      token = data.access_token;
      account = data.user?.email ?? null;
    } catch {
      return showLogin("로그인을 마치지 못했어요. 다시 해 주세요.");
    }
    await checkCloset();
  }

  /** 이 페이지의 로그인만 끝낸다. 앱 로그인과 AI 연결은 그대로 남는다. */
  async function logout() {
    if (!token) return;
    try { await api("/auth/v1/logout?scope=local", { method: "POST" }); } catch { /* 곧 만료된다 */ }
    token = null;
    account = null;
  }

  // MARK: 허용

  /**
   * 옷이 있는 계정인지 먼저 본다. 연결 요청은 내용을 처음 읽은 계정에 묶여서, 요청부터 읽으면
   * 다른 계정으로 바꿔 로그인했을 때 이어 갈 수 없다.
   */
  async function checkCloset() {
    await guarded(async () => {
      const { res } = await api("/rest/v1/clothing_items?select=id&deleted_at=is.null", {
        headers: { prefer: "count=exact", range: "0-0" },
      });
      const count = Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
      if (count > 0) return await review(count);
      $("continue").onclick = () => { setBusy(true); guarded(() => review(0)); };
      showEmpty(account, true);
    });
  }

  async function review(count) {
    const { id } = store.read();
    const { data } = await api(`/auth/v1/oauth/authorizations/${encodeURIComponent(id)}`);
    // 전에 허용한 적이 있으면 서버가 바로 돌아갈 주소를 준다.
    if (data.redirect_url) return await leave(data.redirect_url);

    const ai = trusted(data.redirect_uri);
    if (!ai) return await refuse();
    request = { id, ...ai };
    showAllow(account, count);
  }

  async function guarded(work) {
    try {
      await work();
    } catch (e) {
      await logout();
      if (e instanceof ApiError && e.status < 500) return expired();
      message("연결하지 못했어요", "잠시 뒤에 쓰던 AI로 돌아가서 다시 연결해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function refuse() {
    await logout();
    store.clear();
    message("연결할 수 없는 곳이에요", "'오늘의 코디'는 지금 Claude와 ChatGPT에만 연결할 수 있어요.");
  }

  async function decide(action) {
    setBusy(true);
    $("allow-error").hidden = true;
    try {
      const { data } = await api(`/auth/v1/oauth/authorizations/${encodeURIComponent(request.id)}/consent`, {
        method: "POST",
        body: { action },
      });
      await leave(data.redirect_url);
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status < 500) {
        await logout();
        return expired();
      }
      $("allow-error").textContent = "처리하지 못했어요. 잠시 뒤에 다시 눌러 주세요.";
      $("allow-error").hidden = false;
    }
  }

  async function leave(address) {
    if (!trusted(address)) return await refuse();
    await logout();
    store.clear();
    location.replace(address);
  }

  // MARK: 시작

  async function start() {
    // 다른 사이트가 이 화면을 몰래 끼워 넣고 누르게 하는 것을 막는다.
    if (window.top !== window.self) {
      return message("새 창에서 열어 주세요", "안전을 위해 다른 사이트 안에서는 연결할 수 없어요.");
    }
    for (const b of document.querySelectorAll("[data-provider]")) {
      b.addEventListener("click", () => login(b.dataset.provider));
    }
    $("approve").addEventListener("click", () => decide("approve"));
    $("deny").addEventListener("click", () => decide("deny"));
    $("switch").addEventListener("click", async () => { await logout(); showLogin(); });

    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, "", here);

    const id = query.get("authorization_id");
    if (id) {
      store.clear();
      store.write({ id, hint: trusted(document.referrer)?.name });
      return showLogin();
    }
    if (!store.read().id) return expired();

    const code = query.get("code");
    if (code) return await finishLogin(code);

    const error = query.get("error") ?? hash.get("error");
    if (error) {
      const detail = query.get("error_description") ?? hash.get("error_description") ?? "";
      if (detail.includes(NO_ACCOUNT)) return showEmpty(null, false);
      return showLogin(error === "access_denied" ? null : "로그인을 마치지 못했어요. 다시 해 주세요.");
    }
    showLogin();
  }

  // 뒤로 가기로 돌아오면 눌리지 않는 버튼이 남지 않게 한다.
  addEventListener("pageshow", (e) => { if (e.persisted) setBusy(false); });
  start();
})();
