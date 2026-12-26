import { useEffect, useState } from 'react';
import {
  DataTable,
  Table,
  TableHead,
  TableRow,
  TableHeader,
  TableBody,
  TableCell,
  TableContainer,
  TableToolbar,
  TableToolbarContent,
  TableToolbarSearch,
  Button,
  Tile,
  InlineNotification,
  Tag,
} from '@carbon/react';
import { DocumentPdf, Renew } from '@carbon/icons-react';

const headers = [
  { key: 'District', header: 'District' },
  { key: 'TotalSchools', header: 'Total Schools' },
  { key: 'SchoolsRegistered', header: 'Schools Reg.' },
  { key: 'SchoolPercent', header: 'School %' },
  { key: 'TotalStudents', header: 'Total Students' },
  { key: 'StudentsRegistered', header: 'Students Reg.' },
  { key: 'StudentPercent', header: 'Student %' },
];

const getStatusInfo = (pct) => {
  if (pct >= 80) return { label: 'Excellent', type: 'green' };
  if (pct >= 60) return { label: 'Good', type: 'blue' };
  if (pct >= 40) return { label: 'Needs Attention', type: 'magenta' };
  return { label: 'Critical', type: 'red' };
};

export default function App() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [notification, setNotification] = useState(null);

  const apiUrl = import.meta.env.VITE_APPS_SCRIPT_URL;

  const fetchData = async () => {
    if (!apiUrl) {
      setNotification({
        kind: 'error',
        title: 'Missing API URL',
        subtitle: 'VITE_APPS_SCRIPT_URL is not set in frontend/.env. Add it and restart npm run dev.',
      });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(apiUrl);
      const json = await res.json();
      if (json.status === 'success' && Array.isArray(json.data)) {
        const formatted = json.data.map((item, idx) => {
          const totSch = Number(item.TotalSchools || 0);
          const regSch = Number(item.SchoolsRegistered || 0);
          const totStu = Number(item.TotalStudents || 0);
          const regStu = Number(item.StudentsRegistered || 0);

          const schoolPctNum = totSch > 0 ? (regSch / totSch) * 100 : 0;
          const studentPctNum = totStu > 0 ? (regStu / totStu) * 100 : 0;

          return {
            ...item,
            id: `${item.ID ?? 'row'}-${idx}`,
            schoolPctNum,
            studentPctNum,
            SchoolPercent: `${schoolPctNum.toFixed(1)}%`,
            StudentPercent: `${studentPctNum.toFixed(1)}%`,
          };
        });
        setRows(formatted);
      } else {
        setNotification({
          kind: 'error',
          title: 'Data Error',
          subtitle: json.message || 'Unexpected response format from Google Sheets.',
        });
      }
    } catch (err) {
      setNotification({ kind: 'error', title: 'Fetch Error', subtitle: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleGenerateReport = async () => {
    const totalSchools = rows.reduce((sum, r) => sum + Number(r.TotalSchools || 0), 0);
    const schoolsRegistered = rows.reduce((sum, r) => sum + Number(r.SchoolsRegistered || 0), 0);
    const totalStudents = rows.reduce((sum, r) => sum + Number(r.TotalStudents || 0), 0);
    const studentsRegistered = rows.reduce((sum, r) => sum + Number(r.StudentsRegistered || 0), 0);

    const schPct = totalSchools > 0 ? ((schoolsRegistered / totalSchools) * 100).toFixed(1) : '0.0';
    const stuPct = totalStudents > 0 ? ((studentsRegistered / totalStudents) * 100).toFixed(1) : '0.0';

    // Sort districts by Student Registration % (highest to lowest)
    const rankedDistricts = [...rows].sort((a, b) => b.studentPctNum - a.studentPctNum);
    const top4Districts = rankedDistricts.slice(0, 4);
    const laggingDistricts = rankedDistricts.filter((d) => d.studentPctNum < 60);
    const bottomDistricts = laggingDistricts.length > 0
      ? laggingDistricts.slice(-4).reverse()
      : rankedDistricts.slice(-3).reverse();

    // Build table-wise status list
    const statusTable = rankedDistricts.map((d, idx) => ({
      rank: idx + 1,
      district: d.District,
      schoolsRegistered: Number(d.SchoolsRegistered || 0),
      totalSchools: Number(d.TotalSchools || 0),
      schoolPct: d.SchoolPercent,
      studentsRegistered: Number(d.StudentsRegistered || 0),
      totalStudents: Number(d.TotalStudents || 0),
      studentPct: d.StudentPercent,
      status: getStatusInfo(d.studentPctNum),
    }));

    // Build dynamic major actions for betterment
    const actions = [];
    if (bottomDistricts.length > 0) {
      const names = bottomDistricts.map((d) => d.District).join(', ');
      actions.push(`Prioritize immediate review meetings with District Coordinators and School IT Coordinators in lagging districts: ${names}.`);
    }
    const lowSchoolReg = rows.filter((r) => r.schoolPctNum < 70);
    if (lowSchoolReg.length > 0) {
      actions.push(`Complete school-level onboarding in ${lowSchoolReg.length} district(s) where school registration is currently below 70%.`);
    }
    actions.push(`Conduct targeted student registration drives in schools with registered school status but low student enrollment (<60%).`);
    actions.push(`Share best practices and workflow checklists from the top-performing district (${top4Districts[0]?.District || 'N/A'}) with remaining districts.`);
    actions.push(`Schedule a weekly progress check-in via Google Sheets dashboard until overall state student registration crosses 85%.`);

    const summaryText = `Across ${rows.length} districts: ${schoolsRegistered}/${totalSchools} schools (${schPct}%) and ${studentsRegistered}/${totalStudents} students (${stuPct}%) registered for Mukulam. Top district: ${top4Districts[0]?.District || 'N/A'} (${top4Districts[0]?.StudentPercent || '0%'}).`;

    const newReport = {
      action: 'saveReport',
      districtsCount: rows.length,
      totalSchools,
      schoolsRegistered,
      schPct,
      totalStudents,
      studentsRegistered,
      stuPct,
      summary: summaryText,
      top4Districts,
      statusTable,
      actions,
      generatedAt: new Date().toLocaleString(),
    };

    setReport(newReport);

    try {
      await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(newReport),
      });
      setNotification({
        kind: 'success',
        title: 'Saved',
        subtitle: 'Mukulam report logged to Google Sheets.',
      });
    } catch (err) {
      setNotification({
        kind: 'error',
        title: 'Save Failed',
        subtitle: err.message,
      });
    }
  };

  return (
    <div className="report-container">
      {notification && (
        <div className="no-print" style={{ marginBottom: '1rem' }}>
          <InlineNotification
            kind={notification.kind}
            title={notification.title}
            subtitle={notification.subtitle}
            onClose={() => setNotification(null)}
          />
        </div>
      )}

      <div className="no-print">
        <DataTable rows={rows} headers={headers} isSortable>
          {({ rows, headers, getTableProps, getHeaderProps, getRowProps, onInputChange }) => (
            <TableContainer
              title="Mukulam Programme — District Dashboard"
              description="Live registration data across 14 districts of Kerala pulled from Google Sheets."
            >
              <TableToolbar>
                <TableToolbarContent>
                  <TableToolbarSearch onChange={onInputChange} />
                  <Button kind="ghost" renderIcon={Renew} onClick={fetchData}>
                    Refresh
                  </Button>
                  <Button onClick={handleGenerateReport} disabled={loading || rows.length === 0}>
                    Generate Report
                  </Button>
                </TableToolbarContent>
              </TableToolbar>
              <Table {...getTableProps()}>
                <TableHead>
                  <TableRow>
                    {headers.map((header) => {
                      const { key, ...headerProps } = getHeaderProps({ header });
                      return (
                        <TableHeader key={key} {...headerProps}>
                          {header.header}
                        </TableHeader>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => {
                    const { key, ...rowProps } = getRowProps({ row });
                    return (
                      <TableRow key={key} {...rowProps}>
                        {row.cells.map((cell) => (
                          <TableCell key={cell.id}>{cell.value}</TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DataTable>
      </div>

      {report && (
        <Tile style={{ marginTop: '2rem', padding: '2rem', background: '#fff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3>Mukulam Programme — Executive Summary Report</h3>
              <p style={{ color: '#525252', marginTop: '0.25rem' }}>
                Generated on: {report.generatedAt}
              </p>
            </div>
            <Button
              className="no-print"
              renderIcon={DocumentPdf}
              onClick={() => window.print()}
            >
              Print / Save as PDF
            </Button>
          </div>

          {/* 1. Overall Summary Table */}
          <h4 style={{ marginTop: '1.75rem', marginBottom: '0.75rem' }}>1. Statewide Overview</h4>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableHeader>Metric</TableHeader>
                <TableHeader>Registered</TableHeader>
                <TableHeader>Total</TableHeader>
                <TableHeader>Percentage</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell><strong>Districts Reported</strong></TableCell>
                <TableCell>{report.districtsCount}</TableCell>
                <TableCell>14</TableCell>
                <TableCell>{((report.districtsCount / 14) * 100).toFixed(1)}%</TableCell>
              </TableRow>
              <TableRow>
                <TableCell><strong>Schools</strong></TableCell>
                <TableCell>{report.schoolsRegistered}</TableCell>
                <TableCell>{report.totalSchools}</TableCell>
                <TableCell>{report.schPct}%</TableCell>
              </TableRow>
              <TableRow>
                <TableCell><strong>Students</strong></TableCell>
                <TableCell>{report.studentsRegistered}</TableCell>
                <TableCell>{report.totalStudents}</TableCell>
                <TableCell>{report.stuPct}%</TableCell>
              </TableRow>
            </TableBody>
          </Table>

          {/* 2. Top 4 Districts */}
          <h4 style={{ marginTop: '2rem', marginBottom: '0.75rem' }}>2. Top 4 Performing Districts</h4>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableHeader>Rank</TableHeader>
                <TableHeader>District</TableHeader>
                <TableHeader>Schools Reg. (%)</TableHeader>
                <TableHeader>Students Reg. (%)</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {report.top4Districts.map((d, idx) => (
                <TableRow key={d.id}>
                  <TableCell>#{idx + 1}</TableCell>
                  <TableCell><strong>{d.District}</strong></TableCell>
                  <TableCell>{d.SchoolsRegistered} / {d.TotalSchools} ({d.SchoolPercent})</TableCell>
                  <TableCell>{d.StudentsRegistered} / {d.TotalStudents} ({d.StudentPercent})</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* 3. District-wise Status Table */}
          <h4 style={{ marginTop: '2rem', marginBottom: '0.75rem' }}>3. District-wise Registration Status</h4>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableHeader>Rank</TableHeader>
                <TableHeader>District</TableHeader>
                <TableHeader>Schools Reg.</TableHeader>
                <TableHeader>School %</TableHeader>
                <TableHeader>Students Reg.</TableHeader>
                <TableHeader>Student %</TableHeader>
                <TableHeader>Status</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {report.statusTable.map((item) => (
                <TableRow key={item.district}>
                  <TableCell>{item.rank}</TableCell>
                  <TableCell>{item.district}</TableCell>
                  <TableCell>{item.schoolsRegistered} / {item.totalSchools}</TableCell>
                  <TableCell>{item.schoolPct}</TableCell>
                  <TableCell>{item.studentsRegistered} / {item.totalStudents}</TableCell>
                  <TableCell>{item.studentPct}</TableCell>
                  <TableCell>
                    <Tag type={item.status.type} size="sm">{item.status.label}</Tag>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* 4. Major Actions for Betterment */}
          <h4 style={{ marginTop: '2rem', marginBottom: '0.75rem' }}>4. Major Actions for Betterment</h4>
          <ol style={{ paddingLeft: '1.25rem', lineHeight: '1.7' }}>
            {report.actions.map((act, idx) => (
              <li key={idx} style={{ marginBottom: '0.5rem' }}>{act}</li>
            ))}
          </ol>
        </Tile>
      )}
    </div>
  );
}