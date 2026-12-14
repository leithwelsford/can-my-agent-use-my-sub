import Link from 'next/link';
import { link } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="max-w-2xl space-y-3">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Page not found</h1>
      <p>That plan, harness or page does not exist, or it has been renamed.</p>
      <p>
        <Link className={link} href="/" prefetch={false}>
          Go to the matrix
        </Link>
      </p>
    </div>
  );
}
