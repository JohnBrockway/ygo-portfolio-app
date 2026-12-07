// A region (EN, JP and so on) as a tag. Always in capitals, whichever page or tile it is on.
export function RegionTag({ region }: { region: string }) {
  return <span className="tag">{region.toUpperCase()}</span>;
}
