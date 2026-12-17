import { isAxiosError } from 'axios';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { requestError } from '../api-ui';
import { Button } from './ui/button';
import { Card } from './ui/card';

export function RecordUnavailable({ title, error, returnTo, returnLabel, retry }: {
  title: string; error: unknown; returnTo: string; returnLabel: string; retry: () => void;
}) {
  const missing = isAxiosError(error) && error.response?.status === 404;
  return <main className="content">
    <Card as="section" className="record-unavailable">
      <h1>{missing ? `${title} not found` : `${title} unavailable`}</h1>
      <p role="alert">{requestError(error)}</p>
      <div className="actions">
        <Button asChild variant="outline"><Link to={returnTo}><ArrowLeft size={16} aria-hidden="true" />{returnLabel}</Link></Button>
        {!missing && <Button variant="outline" onClick={retry}>Retry</Button>}
      </div>
    </Card>
  </main>;
}
