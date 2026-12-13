export function SkeletonList() {
  return (
    <div className="ib-page-container" aria-busy="true" aria-label="Loading encrypted vault">
      <div className="ib-strap-line">
        <span className="ib-skel ib-skel-sm" style={{ width: 220 }} />
      </div>
      <div className="ib-front-grid">
        <div className="ib-feature-col">
          <div className="ib-lead-skeleton">
            <span className="ib-skel ib-skel-sm" style={{ width: 120 }} />
            <span className="ib-skel ib-skel-lg" style={{ width: '88%' }} />
            <span className="ib-skel ib-skel-lg" style={{ width: '64%' }} />
            <span className="ib-skel ib-skel-sm" style={{ width: 190 }} />
          </div>
          <div className="ib-skel-rows">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="ib-skel-row">
                <span className="ib-skel ib-skel-circle" />
                <div className="ib-skel-row-lines">
                  <span className="ib-skel ib-skel-md" style={{ width: `${72 + (idx % 3) * 8}%` }} />
                  <span className="ib-skel ib-skel-xs" style={{ width: 140 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="ib-rail-col">
          <span className="ib-skel ib-skel-sm" style={{ width: 140, marginBottom: 16 }} />
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="ib-skel-rail-item">
              <span className="ib-skel ib-skel-xs" style={{ width: 64 }} />
              <span className="ib-skel ib-skel-sm" style={{ width: '95%' }} />
              <span className="ib-skel ib-skel-sm" style={{ width: '82%' }} />
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
