// サービス早見カード：一覧・詳細・フラッシュカード・解説の中のサービス名リンク
// ITパスポート版の「用語集」と同じ役割に、「似たサービスとの違い」を足したもの。
(function () {
  const { el, make, S, save, show } = App;
  const CARDS = App.cards;
  const CMAP = {};
  CARDS.forEach((c) => { CMAP[c.id] = c; });
  const GROUPS = ["概念・料金", "コンピューティング", "ストレージ", "データベース", "ネットワーク", "セキュリティ", "管理・監視", "その他"];
  const groupsInUse = () => GROUPS.filter((g) => CARDS.some((c) => c.group === g))
    .concat(Array.from(new Set(CARDS.map((c) => c.group))).filter((g) => GROUPS.indexOf(g) < 0));
  const cardKey = (c) => "card:" + c.id + "@1";
  const cardVerified = (c) => c.status === "verified" || !!S.verified[cardKey(c)];
  // 苦手：「まだ」が2回以上で、「覚えた」より多い
  const isWeak = (c) => { const m = S.cardMarks[c.id]; return !!m && m.ng >= 2 && m.ng > (m.ok || 0); };

  // ---------- 一覧 ----------
  let ngOnly = false;
  let backTo = "cards-screen";
  function renderList() {
    const q = el("c-search").value.trim().toLowerCase();
    const hit = (c) => !q || [c.name, c.oneLine, c.group].concat(c.alias || []).some((s) => String(s).toLowerCase().indexOf(q) >= 0);
    const list = CARDS.filter((c) => hit(c) && (!ngOnly || isWeak(c)));
    el("c-count").textContent = list.length + "枚" + (ngOnly ? "（苦手だけ）" : "") + "　押すと、くわしく見られます";
    const box = el("c-list");
    box.innerHTML = "";
    groupsInUse().forEach((g) => {
      const items = list.filter((c) => c.group === g);
      if (!items.length) return;
      box.appendChild(make("h3", "c-group", g));
      items.forEach((c) => {
        const b = make("button", "c-item");
        b.append(make("strong", null, c.name));
        if (isWeak(c)) b.append(make("span", "st", "★苦手"));
        if (!cardVerified(c)) b.append(make("span", "badge-unv small", "未確認"));
        b.append(make("span", "one", c.oneLine));
        b.addEventListener("click", () => { backTo = "cards-screen"; showDetail(c); });
        box.appendChild(b);
      });
    });
    if (!list.length) box.appendChild(make("p", "stats-cap", ngOnly ? "苦手なカードはありません。フラッシュカードで「まだ」が続いたカードが、ここに入ります。" : "見つかりませんでした。"));
  }
  function showList() {
    renderFlashOpts();
    renderList();
    show("cards-screen");
  }

  // ---------- 詳細 ----------
  let detail = null;
  function showDetail(c) {
    detail = c;
    el("cd-group").textContent = c.group;
    el("cd-status").classList.toggle("hidden", cardVerified(c));
    const extra = (c.alias || []).filter((a) => c.name.indexOf(a) < 0); // 名前に含まれる別名（Amazon S3 の S3）は出さない
    el("cd-name").textContent = c.name + (extra.length ? "（" + extra.join("・") + "）" : "");
    el("cd-one").textContent = c.oneLine;
    const use = el("cd-use");
    use.innerHTML = "";
    c.useFor.forEach((u) => use.appendChild(make("li", null, u)));
    const not = el("cd-not");
    not.innerHTML = "";
    c.notThis.forEach((n) => {
      const o = CMAP[n.id];
      const li = make("li");
      const b = make("button", null, o.name);
      b.addEventListener("click", () => showDetail(o));
      li.append(b, " … " + n.diff);
      not.appendChild(li);
    });
    el("cd-not-wrap").classList.toggle("hidden", !c.notThis.length);
    App.renderRefs(el("cd-refs"), c.refs);
    el("cd-checked").textContent = "内容を確かめた日：" + App.dayLabelY(c.checked) + "（Claude が根拠のページを読んで確認）";
    const v = el("cd-verify");
    v.disabled = cardVerified(c);
    v.textContent = v.disabled ? "確認済み ✓" : "根拠を読んで、正しいと確認した";
    el("cd-back").textContent = backTo === "result-screen" ? "解説に戻る" : "カードの一覧に戻る";
    show("card-detail-screen");
  }

  // ---------- フラッシュカード ----------
  let dir = "name";   // name：名前→説明 ／ desc：説明→名前
  let fl = null;      // { queue:[{c, again}], ok, ng, total, back }
  function renderFlashOpts() {
    const sel = el("flash-group");
    const cur = sel.value || "all";
    sel.innerHTML = "";
    sel.appendChild(new Option("すべて（" + CARDS.length + "枚）", "all"));
    groupsInUse().forEach((g) => sel.appendChild(new Option(g + "（" + CARDS.filter((c) => c.group === g).length + "枚）", g)));
    sel.value = cur;
    if (sel.value !== cur) sel.value = "all";
    const box = el("flash-dir");
    box.innerHTML = "";
    [["name", "名前 → 説明"], ["desc", "説明 → 名前"]].forEach((it) => {
      const b = make("button", "seg-btn", it[1]);
      b.setAttribute("aria-pressed", dir === it[0]);
      b.addEventListener("click", () => { dir = it[0]; renderFlashOpts(); });
      box.appendChild(b);
    });
  }
  function startFlash(weakOnly) {
    const g = el("flash-group").value;
    let list = CARDS.filter((c) => (weakOnly ? isWeak(c) : g === "all" || c.group === g));
    if (!list.length) {
      el("c-count").textContent = weakOnly ? "苦手なカードはまだありません。" : "この範囲にカードがありません。";
      return;
    }
    list = Logic.shuffledOrder(list.length).map((i) => list[i]);
    fl = { queue: list.map((c) => ({ c: c, again: false })), ok: 0, ng: 0, total: list.length, back: false, n: 0 };
    nextFlash();
  }
  function nextFlash() {
    if (!fl.queue.length) return showFlashResult();
    fl.back = false;
    fl.n += 1;
    renderFlash();
    show("flash-screen");
  }
  function renderFlash() {
    const it = fl.queue[0], c = it.c;
    // おもて：向きに合わせて「名前」か「説明」。うら：答え合わせのため、名前・説明・使う場面を全部出す
    const frontIsName = dir === "name";
    el("fl-meta").textContent = (fl.n) + "枚目" + (it.again ? "（もう一度）" : "") + "　のこり " + (fl.queue.length - 1) + "枚　" + c.group;
    const card = el("fl-card");
    card.classList.toggle("back", fl.back);
    card.classList.toggle("desc", !fl.back && !frontIsName);
    el("fl-side").textContent = fl.back ? "うら" : "おもて";
    el("fl-main").textContent = fl.back || frontIsName ? c.name : c.oneLine;
    el("fl-sub").textContent = fl.back ? c.oneLine + "\n使う場面：" + c.useFor.join("、") : "";
    el("fl-hint").classList.toggle("hidden", fl.back);
    el("fl-flip").classList.toggle("hidden", fl.back);
    el("fl-judge").classList.toggle("hidden", !fl.back);
  }
  function flip() {
    fl.back = !fl.back;
    renderFlash();
  }
  function judge(ok) {
    const it = fl.queue.shift(), c = it.c;
    const m = S.cardMarks[c.id] || { ok: 0, ng: 0 };
    if (ok) m.ok += 1; else m.ng += 1;
    S.cardMarks[c.id] = m;
    save("cardMarks");
    if (!it.again) { if (ok) fl.ok += 1; else fl.ng += 1; }
    if (!ok && !it.again) fl.queue.push({ c: c, again: true }); // 「まだ」は最後にもう一度（2回目はもう入れない）
    nextFlash();
  }
  function showFlashResult() {
    el("fr-ok").textContent = fl.ok;
    el("fr-total").textContent = "/ " + fl.total + "枚 覚えた";
    el("fr-msg").textContent = fl.ng ? "まだのカード " + fl.ng + "枚は、もう一度見ておきましょう。「まだ」が続くと★苦手に入ります。" : "全部覚えていました。";
    show("flash-result-screen");
  }

  // ---------- 解説の中のサービス名 ----------
  App.setLinker((text) => {
    const f = document.createDocumentFragment();
    let pos = 0;
    Logic.findCardTerms(text, CARDS).forEach((m) => {
      f.append(text.slice(pos, m.start));
      const b = make("button", "term", text.slice(m.start, m.end));
      b.type = "button";
      b.addEventListener("click", () => showTermCard(m.card));
      f.append(b);
      pos = m.end;
    });
    f.append(text.slice(pos));
    return f;
  });
  function showTermCard(c) {
    const box = el("r-termcard");
    box.innerHTML = "";
    box.append(make("strong", null, c.name), make("p", null, c.oneLine));
    const more = make("button", "more", "くわしく見る（似たサービスとの違い）");
    more.addEventListener("click", () => { backTo = "result-screen"; showDetail(c); });
    box.append(more);
    box.classList.remove("hidden");
  }

  // ---------- ボタン ----------
  el("go-cards").addEventListener("click", showList);
  el("c-search").addEventListener("input", renderList);
  el("c-ng-only").addEventListener("click", () => {
    ngOnly = !ngOnly;
    el("c-ng-only").setAttribute("aria-pressed", ngOnly);
    renderList();
  });
  el("cd-back").addEventListener("click", () => {
    if (backTo === "result-screen") show("result-screen");
    else showList();
  });
  el("cd-verify").addEventListener("click", () => {
    S.verified[cardKey(detail)] = 1;
    save("verified");
    showDetail(detail);
  });
  el("go-flash").addEventListener("click", () => startFlash(false));
  el("go-flash-ng").addEventListener("click", () => startFlash(true));
  el("fl-card").addEventListener("click", flip);
  el("fl-flip").addEventListener("click", flip);
  el("fl-ok").addEventListener("click", () => judge(true));
  el("fl-ng").addEventListener("click", () => judge(false));
  el("fr-again").addEventListener("click", () => startFlash(false));
  el("fr-back").addEventListener("click", showList);
  window.Cards = { isWeak: isWeak, showDetail: showDetail };
})();
