import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";

const maxTags = 24;
const maxTagLength = 48;
const lengthMessage = `Use ${maxTagLength} characters or fewer per tag.`;

type Props = {
  tags: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
};

export function TagInput({ tags, onChange, disabled = false }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; temporary?: boolean } | null>(null);
  const tooLong = text.trim().length > maxTagLength;
  const message = tooLong ? lengthMessage : feedback?.message;

  useEffect(() => {
    if (!feedback?.temporary) return;
    const timer = window.setTimeout(() => setFeedback(null), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function addTags(values: string[]) {
    const next = [...tags];
    const added: string[] = [];
    const seen = new Set(tags.map((tag) => tag.toLowerCase()));
    let problem = "";
    let duplicate = "";
    for (const value of values) {
      const tag = value.trim();
      if (!tag) continue;
      const key = tag.toLowerCase();
      if (seen.has(key)) {
        duplicate = tag;
        continue;
      }
      if (tag.length > maxTagLength) {
        problem = lengthMessage;
        continue;
      }
      if (next.length >= maxTags) {
        problem = `You can add up to ${maxTags} tags.`;
        break;
      }
      seen.add(key);
      next.push(tag);
      added.push(tag);
    }

    setFeedback(problem ? { message: problem } : duplicate ? { message: `“${duplicate}” is already a tag.`, temporary: true } : null);
    if (added.length) {
      onChange(next);
      setAnnouncement(`Added ${added.length === 1 ? "tag" : "tags"} ${added.join(", ")}.`);
    }
    return !problem;
  }

  function removeTag(index: number) {
    onChange(tags.filter((_, position) => position !== index));
    setFeedback(null);
    setAnnouncement(`Removed tag ${tags[index]}.`);
    input.current?.focus();
  }

  function commitText() {
    if (addTags(text.split(","))) setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Backspace" && !text && tags.length) {
      event.preventDefault();
      if (!event.repeat) removeTag(tags.length - 1);
    }
    if (event.key === "Enter" || event.key === "," || (event.key === "Tab" && text.trim())) {
      if (event.key !== "Tab") event.preventDefault();
      commitText();
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    if (!pasted.includes(",")) return;
    event.preventDefault();
    addTags(pasted.split(","));
  }

  return (
    <div className="workspace-tag-field">
      <label htmlFor={id}>Tags</label>
      <ul className="workspace-tag-box" role="list" aria-label="Current tags" data-disabled={disabled || undefined}
        onClick={() => input.current?.focus()}>
        {tags.map((tag, index) => (
          <li className="workspace-tag-chip" key={tag}>
            <span>{tag}</span>
            <button type="button" aria-label={`Remove tag ${tag}`} disabled={disabled} onClick={() => removeTag(index)}>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
        <li className="workspace-tag-entry" role="presentation">
          <input ref={input} id={id} value={text} placeholder="Add a tag…" autoComplete="off" disabled={disabled}
            aria-invalid={tooLong || undefined} aria-describedby={message ? `${id}-message` : undefined}
            onChange={(event) => {
              const value = event.target.value;
              if (value.endsWith(",") && !(event.nativeEvent as InputEvent).isComposing) {
                const candidate = value.slice(0, -1);
                setText(addTags(candidate.split(",")) ? "" : candidate);
              } else {
                setText(value);
                setFeedback(null);
              }
            }} onKeyDown={onKeyDown} onPaste={onPaste} />
        </li>
      </ul>
      <p className="workspace-tag-message" id={`${id}-message`} role="status">{message}</p>
      <span className="sr-only" role="status">{announcement}</span>
    </div>
  );
}
