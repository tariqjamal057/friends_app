export interface BenefitListProps {
  benefits: string[];
}

export function BenefitList({ benefits }: BenefitListProps) {
  if (benefits.length === 0) return null;
  return (
    <ul style={{ margin: 0, paddingLeft: 'var(--fl-space-4)', color: 'var(--fl-neutral-600)', fontSize: 'var(--fl-font-sm)' }}>
      {benefits.map((b) => (
        <li key={b}>{b}</li>
      ))}
    </ul>
  );
}
