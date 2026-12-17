import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, FilterX } from 'lucide-react';
import { Button } from './ui/button';
import './guide.css';

type GuideProps = {
  title: string;
  children: ReactNode;
  steps?: string[];
  link?: [string, string];
  actions?: ReactNode;
};

export function Guide({ title, children, steps, link, actions }: GuideProps) {
  return <section className="task-guide">
    <div>
      <h2>{title}</h2>
      <p>{children}</p>
      {(actions || link) && <div className="actions">
        {actions}
        {link && <Button asChild variant={actions ? 'outline' : 'default'}>
          <Link to={link[0]}>{link[1]}<ArrowRight size={16} aria-hidden="true" /></Link>
        </Button>}
      </div>}
    </div>
    {steps && <ol>{steps.map((step, index) => <li key={step}><span aria-hidden="true">{index + 1}</span>{step}</li>)}</ol>}
  </section>;
}

export function NoMatches({ subject, reset }: { subject: string; reset: () => void }) {
  return <div className="filter-empty">
    <p role="status">No {subject} match these filters.</p>
    <Button variant="outline" onClick={reset}><FilterX size={16} aria-hidden="true" />Clear filters</Button>
  </div>;
}
