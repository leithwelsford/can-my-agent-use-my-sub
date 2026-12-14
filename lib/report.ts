/** Builds the links used by the "report a change" form. Pure, so it can run in the browser. */

export interface ReportInput {
  /** Human-readable cell, e.g. "Acme Max in ExampleCode", or free text. */
  cell: string;
  /** Link to the source that shows the change. */
  link: string;
  note: string;
}

export function reportTitle(input: ReportInput): string {
  return `Rule change: ${input.cell.trim() || 'unspecified cell'}`;
}

export function reportBody(input: ReportInput): string {
  return [
    `**Cell:** ${input.cell.trim() || '(not given)'}`,
    `**Source link:** ${input.link.trim() || '(not given)'}`,
    '',
    '**What changed:**',
    input.note.trim() || '(no note)',
    '',
    '---',
    'Submitted from the "report a change" form. Nothing is published until a maintainer verifies the source.',
  ].join('\n');
}

/** A prefilled "new issue" URL on the given `owner/repo`. */
export function buildIssueUrl(repo: string, input: ReportInput): string {
  const params = new URLSearchParams({
    title: reportTitle(input),
    body: reportBody(input),
    labels: 'rule-change',
  });
  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

/** The mailto fallback for people without a GitHub account. */
export function buildMailtoUrl(email: string, input: ReportInput): string {
  const subject = encodeURIComponent(reportTitle(input));
  const body = encodeURIComponent(reportBody(input).replace(/\*\*/g, ''));
  return `mailto:${email}?subject=${subject}&body=${body}`;
}
