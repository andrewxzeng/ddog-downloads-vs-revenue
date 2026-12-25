# Recalculates the workbook in Excel, adds charts, and checks every correlation against the independent script.
param([string]$PngDir)
$path = (Resolve-Path 'DDOG_downloads_vs_revenue.xlsx').Path
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false; $xl.DisplayAlerts = $false
try {
  $wb = $xl.Workbooks.Open($path)
  $xl.CalculateFull()
  $q = $wb.Worksheets.Item('Quarterly')
  $ws = $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item('Correlation')); $ws.Name = 'Charts'
  $xl.ActiveWindow.DisplayGridlines = $false
  $ws.Range('A1').Value2 = 'YoY growth: DDOG revenue vs downloads of its packages, 2021Q3 on'
  $ws.Range('A1').Font.Bold = $true; $ws.Range('A1').Font.Size = 13; $ws.Range('A1').Font.Name = 'Arial'
  $ws.Range('A2').Value2 = '2026Q4 downloads run through Dec 23, 2026; revenue is not yet reported. Each panel has its own scale.'
  $ws.Range('A2').Font.Name = 'Arial'; $ws.Range('A2').Font.Size = 10
  # rows: 2017Q1 = 5, so 2021Q3 = 23 and 2026Q4 = 44
  $defs = @(@('DDOG revenue, YoY growth', 'E', 0x191919), @('Datadog npm packages, YoY growth in downloads per day', 'I', 0xe07d25), @('Datadog PyPI packages, YoY growth in downloads per day', 'M', 0x3072f4))
  $i = 0
  foreach ($d in $defs) {
    $co = $ws.ChartObjects().Add(5, 45 + 205 * $i, 760, 195); $ch = $co.Chart; $ch.ChartType = 4
    while ($ch.SeriesCollection().Count) { $null = $ch.SeriesCollection(1).Delete() }
    $s = $ch.SeriesCollection().NewSeries(); $s.Name = $d[0]
    $s.Values = $q.Range("$($d[1])23:$($d[1])44"); $s.XValues = $q.Range('A23:A44')
    $s.Format.Line.ForeColor.RGB = $d[2]; $s.Format.Line.Weight = 2
    $ch.HasLegend = $false; $ch.HasTitle = $true; $ch.ChartTitle.Text = $d[0]; $ch.ChartTitle.Font.Size = 11; $ch.ChartTitle.Font.Bold = $true
    $ax = $ch.Axes(2); $ax.TickLabels.NumberFormat = '0%'; $ax.MinimumScale = 0; $ax.MajorGridlines.Format.Line.ForeColor.RGB = 0xe7e7e7
    $ch.Axes(1).TickLabels.Font.Size = 8
    if ($PngDir) { $co.Activate(); $null = $ch.Export("$PngDir\chart$i.png") }
    $i++
  }
  $c = $wb.Worksheets.Item('Correlation'); $bad = 0; $checks = Get-Content data/checks.json -Raw | ConvertFrom-Json
  foreach ($k in $checks) {
    $r = $c.Range($k.cell).Value2; $n = $c.Range($k.ncell).Value2
    if ($r -isnot [double] -or [math]::Abs($r - $k.r) -gt 0.0005 -or $n -ne $k.n) { $bad++; "MISMATCH $($k.cell): sheet $r (n=$n) vs script $($k.r) (n=$($k.n))" }
  }
  "correlations checked: $($checks.Count), mismatches: $bad"
  $err = 0; foreach ($w in $wb.Worksheets) { try { $err += $w.UsedRange.SpecialCells(-4123, 16).Count } catch {} }
  "formula errors: $err"
  $c.Activate(); $null = $c.Range('A1').Select()
  if ($PngDir) { $c.PageSetup.Orientation = 2; $c.PageSetup.Zoom = $false; $c.PageSetup.FitToPagesWide = 1; $c.PageSetup.FitToPagesTall = 1; $c.ExportAsFixedFormat(0, "$PngDir\corr.pdf") }
  $wb.Save(); $wb.Close($false)
} finally { $xl.Quit(); $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
