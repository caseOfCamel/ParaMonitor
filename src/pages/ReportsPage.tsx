import { useCallback, useEffect, useState } from 'react';
import type { StoredReport } from '../auth';
import { useSchoolUser } from '../cases/loadCourse';
import { fmtSec } from '../cases/runView';
import { VersionTag } from '../components/VersionTag';
import { navigate } from '../nav';
import { stamp } from '../solo/report';

/**
 * Misunderstanding reports sent from solo debriefs. Only an email on the database's admins list
 * can read them (set once with the Firebase CLI; see README). Not linked from the main menu.
 */
export function ReportsPage() {
  const { auth, user } = useSchoolUser();
  const [reader, setReader] = useState<boolean | null>(null);
  const [reports, setReports] = useState<StoredReport[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!auth) return;
    setErr(null);
    try {
      setReports(await auth.readReports());
    } catch (e) {
      setErr(`Couldn't load the reports: ${(e as Error).message}`);
    }
  }, [auth]);

  useEffect(() => {
    if (!auth || !user) return setReader(user === null ? false : null);
    void auth.isReportsReader().then((ok) => {
      setReader(ok);
      if (ok) void load();
    });
  }, [auth, user, load]);

  const del = async (id: string) => {
    if (!auth || !window.confirm('Delete this report?')) return;
    await auth.deleteReport(id);
    setReports((r) => r?.filter((x) => x.id !== id) ?? null);
  };

  return (
    <div className="landing">
      <div className="landing-card reports-page">
        <h2>Misunderstanding reports</h2>
        {user === undefined || reader === null ? (
          <p className="tag">Checking…</p>
        ) : !user ? (
          <>
            <p className="tag">Sign in to read reports.</p>
            <button className="primary big" onClick={() => navigate('/signin/reports')}>
              Sign in
            </button>
          </>
        ) : !reader ? (
          <p className="error">{user.email} can’t read reports. Reports go to the email on the reports list.</p>
        ) : (
          <>
            <div className="rp-bar">
              <span className="tag">
                {reports == null ? 'Loading…' : `${reports.length} report${reports.length === 1 ? '' : 's'}`} · signed in as {user.email}
              </span>
              <button onClick={() => void load()}>Refresh</button>
            </div>
            {err && <p className="error">{err}</p>}
            {reports?.map((r) => (
              <section key={r.id} className="rp-report">
                <div className="rp-head">
                  <b>Case {r.caseId}</b>
                  <span>{r.email}</span>
                  <span>{r.at ? stamp(new Date(r.at)) : ''}</span>
                  <span className="version-tag">{r.version}</span>
                  <button className="small ghost" onClick={() => void del(r.id)}>
                    Delete
                  </button>
                </div>
                <table>
                  <tbody>
                    {r.lines.map((l, i) => (
                      <tr key={i}>
                        <td className="sr-t">{fmtSec(l.t)}</td>
                        <td>“{l.said}”</td>
                        <td className="rp-why">{l.why}</td>
                        <td>{l.meant}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </>
        )}
        <div className="sp-foot">
          <button className="ghost" onClick={() => navigate('/')}>
            Main menu
          </button>
          <VersionTag />
        </div>
      </div>
    </div>
  );
}
