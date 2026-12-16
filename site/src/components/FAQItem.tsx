import { PlusIcon } from "./Icons";

interface Props {
  question: string;
  answer: string;
  index: number;
}

export function FAQItem({ question, answer, index }: Props) {
  return (
    <details className="faq-item" data-index={index + 1}>
      <summary className="faq-item__summary">
        <span className="faq-item__question">{question}</span>
        <span className="faq-item__toggle" aria-hidden="true">
          <PlusIcon className="faq-item__icon" width={18} height={18} />
        </span>
      </summary>
      <div className="faq-item__answer">
        <p>{answer}</p>
      </div>
    </details>
  );
}
