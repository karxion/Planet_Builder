// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { initUiLanguage, setUiLanguage } from "./ui-language";

it("restores Japanese and switches live UI without mutating drafts, map content or option values", async () => {
  const NativeObserver = MutationObserver;
  const observers: MutationObserver[] = [];
  vi.stubGlobal(
    "MutationObserver",
    class extends NativeObserver {
      constructor(callback: MutationCallback) {
        super(callback);
        observers.push(this);
      }
    }
  );
  document.body.innerHTML = `<select data-fpb-language><option value="ko">한국어</option><option value="en">English</option><option value="ja">日本語</option></select><button title="Save">저장</button><input value="入力中の名前"><span data-i18n-skip>사용자 설정</span><svg><text>지도 이름</text></svg><select id="preset"><option>Layers</option></select>`;
  localStorage.setItem("fpb-ui-language", "ja");
  let mutations = 0;
  window.addEventListener("project:changed", () => mutations++);
  initUiLanguage();
  expect(document.documentElement.lang).toBe("ja");
  expect(document.querySelector("button")?.textContent).toBe("保存");
  expect(document.querySelector("button")?.title).toBe("保存");
  expect((document.querySelector("#preset") as HTMLSelectElement).value).toBe("Layers");
  const input = document.querySelector("input")!;
  input.value = "未適用の編集";
  for (const locale of ["en", "ko", "ja"] as const) setUiLanguage(locale);
  expect(input.value).toBe("未適用の編集");
  expect(document.querySelector("[data-i18n-skip]")?.textContent).toBe("사용자 설정");
  expect(document.querySelector("svg text")?.textContent).toBe("지도 이름");
  expect(localStorage.getItem("fpb-ui-language")).toBe("ja");
  const dynamic = document.createElement("button");
  dynamic.textContent = "Next round";
  document.body.append(dynamic);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(dynamic.textContent).toBe("次のラウンド");
  expect(mutations).toBe(0);
  for (const observer of observers) observer.disconnect();
  vi.unstubAllGlobals();
});
