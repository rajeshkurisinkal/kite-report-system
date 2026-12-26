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
  InlineNotification
} from '@carbon/react';
import { DocumentPdf, Renew } from '@carbon/icons-react';

const headers = [
  { key: 'SchoolName', header: 'School Name' },
  { key: 'District', header: 'District' },
  { key: 'Category', header: 'Category' },
  { key: 'StudentsCount', header: 'Students' },
  { key: 'Status', header: 'Status' },
];

export default function App() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [notification, setNotification] = useState(null);

  const apiUrl = import.meta.env.VITE_APPS_SCRIPT_URL;

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl);
      const json = await res.json();
      if (json.status === 'success') {
        // Carbon DataTable requires every row to have a string 'id'
        const formatted = json.data.map((item, idx) => ({
          ...item,
          id: String(item.ID || idx + 1),
        }));
        setRows(formatted);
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
    const totalStudents = rows.reduce((sum, r) => sum + Number(r.StudentsCount || 0), 0);
    const completed = rows.filter((r) => r.Status === 'Completed').length;
    const summaryText = `${completed} of ${rows.length} programs completed across ${totalStudents} students.`;

    const newReport = {
      totalRecords: rows.length,
      totalStudents,
      completed,
      summary: summaryText,
      generatedAt: new Date().toLocaleString(),
    };

    setReport(newReport);

    // Save report log back to Google Sheets (text/plain avoids CORS preflight)
    try {
      await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(newReport),
      });
      setNotification({ kind: 'success', title: 'Saved', subtitle: 'Report logged to Google Sheets.' });
    } catch (err) {
      console.error('Failed to log report:', err);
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
              title="Program Data Dashboard"
              description="Live data pulled from Google Sheets."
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
                    {headers.map((header) => (
                      <TableHeader {...getHeaderProps({ header })} key={header.key}>
                        {header.header}
                      </TableHeader>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow {...getRowProps({ row })} key={row.id}>
                      {row.cells.map((cell) => (
                        <TableCell key={cell.id}>{cell.value}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DataTable>
      </div>

      {report && (
        <Tile style={{ marginTop: '2rem', padding: '2rem', background: '#fff' }}>
          <h3>Executive Summary Report</h3>
          <p style={{ color: '#525252', marginBottom: '1rem' }}>
            Generated on: {report.generatedAt}
          </p>
          <p><strong>Total Programs:</strong> {report.totalRecords}</p>
          <p><strong>Completed Programs:</strong> {report.completed}</p>
          <p><strong>Total Students Impacted:</strong> {report.totalStudents}</p>
          <p style={{ marginTop: '0.5rem' }}>{report.summary}</p>

          <Button
            className="no-print"
            style={{ marginTop: '1.5rem' }}
            renderIcon={DocumentPdf}
            onClick={() => window.print()}
          >
            Print / Save as PDF
          </Button>
        </Tile>
      )}
    </div>
  );
}