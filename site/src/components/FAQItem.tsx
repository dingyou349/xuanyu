import { PlusIcon } from "./Icons";

interface Props {
  question: string;
  answer: string;
  index: number;
}

export function FAQItem({ question, answer, index }: Props) {
  return (
    <details className="faq-item">
      <summary>
        <span className="faq-item__index">{String(index + 1).padStart(2, "0")}</span>
        <span className="faq-item__question">{question}</span>
        <PlusIcon className="faq-item__icon" width={18} height={18} />
      </summary>
      <div className="faq-item__answer">
        <p>{answer}</p>
      </div>
    </details>
  );
}
