import { Button } from "@/components/ui/button";

import { REVIEW_LABELS, type AnswerReview } from './aiReview';

export function AiReviewNotes({ review, replaced, busy, onRerun, onRewrite }: {
  review: AnswerReview; replaced: boolean; busy: boolean; onRerun: () => void; onRewrite: () => void;
}) {
  return <section className="ai-review-notes" role="region" aria-label="回答审阅">
    <div className="ai-review-heading"><strong>{review.verdict === 'ok' ? '审阅通过' : '审阅批注'}</strong>
      <span>{review.model} · {review.hasData ? '当前挂载数据' : '未附排盘数据'}</span></div>
    {review.summary && <p>{review.summary}</p>}
    {review.hasData && <p className="ai-workspace-field-hint">审阅使用当前数据，可能与原回答生成时的数据不同。</p>}
    {review.issues.length > 0 && <ol>{review.issues.map((item, index) => <li key={index}>
      <strong>{REVIEW_LABELS[item.kind]} · {item.severity}</strong>{item.quote && <span>「{item.quote}」</span>} {item.reason}
    </li>)}</ol>}
    <div className="ai-workspace-item-actions">
      {review.issues.length > 0 && !replaced && <Button disabled={busy} onClick={onRewrite} variant="outline" type="button">按批注重写</Button>}
      <Button disabled={busy} onClick={onRerun} variant="outline" type="button">再审</Button>
    </div>
  </section>;
}
