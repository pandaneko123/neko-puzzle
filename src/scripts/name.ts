// ニックネームの保存。全ゲームで同じ名前を使う
import { NAME_MAX, cleanName } from "../lib/record";
import { read, write } from "./storage";

const NAME_KEY = "neko:name";

export const readName = () => read(NAME_KEY);

/** 名前の欄を使えるようにする。保存できたら onSave を呼び、できなければ理由を出す */
export function setUpNameForm(form: HTMLFormElement, note: HTMLElement, onSave: () => void) {
  const input = form.querySelector("input")!;
  input.addEventListener("input", () => input.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = cleanName(input.value);
    if (name === null) {
      input.setCustomValidity(`${NAME_MAX}文字までの名前を入れてください`);
      input.reportValidity();
      return;
    }
    if (!write(NAME_KEY, name)) {
      note.textContent = "このブラウザでは名前を保存できないため、順位表に載せられません。";
      return;
    }
    onSave();
  });
}
