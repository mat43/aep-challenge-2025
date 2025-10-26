import React, { useState, useEffect, useRef } from 'react';
import initSqlJs from 'sql.js';

const GridStressDashboard = () => {
  const [temperature, setTemperature] = useState(20);
  const [wind, setWind] = useState(50);
  const [month, setMonth] = useState(7);
  const [timeOfDay, setTimeOfDay] = useState(12);
  const [currentPage, setCurrentPage] = useState(1);
  const [db, setDb] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tableauToken, setTableauToken] = useState(null);
  
  const [gridData, setGridData] = useState({
    maxStress: 0,
    firstLineToFail: 'Loading...',
    busConnection: '---',
    lines: []
  });

  const linesPerPage = 10;
  const tableauRef = useRef(null);

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // top-level state
const [tableauReady, setTableauReady] = useState(false);

// load the web component script once
useEffect(() => {
  // if already present, just mark ready
  if (document.querySelector('script[data-tableau-embed="v3"]')) {
    setTableauReady(true);
    return;
  }
  const s = document.createElement('script');
  s.type = 'module';
  s.src = 'https://us-east-1.online.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js';
  s.dataset.tableauEmbed = 'v3';
  s.onload = () => setTableauReady(true);
  s.onerror = (e) => console.error('Failed to load Tableau Embedding API', e);
  document.body.appendChild(s);
}, []);


  // Debounce Tableau parameter updates - only update after user stops moving sliders
  useEffect(() => {
    if (!tableauReady) return;
    
    const updateTableauParameters = async () => {
      const el = tableauRef.current;
      if (!el) {
        console.log('⏳ Viz element not found');
        return;
      }

      let wb;
      try {
        wb = await el.workbook;
      } catch {
        return console.log('⏳ Workbook not ready yet');
      }

      console.log('🎯 Updating Tableau parameters via API:', { temperature, wind, month, timeOfDay });
      try {
        await wb.changeParameterValueAsync('Temp', Number(temperature));
        await wb.changeParameterValueAsync('WindSpeed', Number(wind));
        await wb.changeParameterValueAsync('Month', Number(month));
        await wb.changeParameterValueAsync('Hour', Number(timeOfDay));
        console.log('✅ Parameters updated successfully!');
      } catch (error) {
        console.error('⚠️ Could not update parameters:', error);
      }
    };
    
    const timeoutId = setTimeout(() => {
      updateTableauParameters();
    }, 1000);

    return () => clearTimeout(timeoutId);
  }, [temperature, wind, month, timeOfDay, tableauReady]);


  // Fetch JWT token from backend for Tableau authentication
  useEffect(() => {
    const fetchToken = async () => {
      try {
        console.log('🔐 Fetching Tableau JWT token from backend...');
        const response = await fetch('/api/tableau-token');
        const data = await response.json();
        setTableauToken(data.token);
        console.log('✅ Tableau token received successfully');
      } catch (error) {
        console.error('❌ Failed to fetch Tableau token:', error);
        console.log('💡 Viz will try to load without token (works if viz is public)');
        setTableauToken('public'); // Signal that we tried but failed
      }
    };

    fetchToken();
    // Refresh token every 8 minutes (tokens expire in 10 min)
    const interval = setInterval(fetchToken, 8 * 60 * 1000);
    
    return () => clearInterval(interval);
  }, []);

  // Wait until the web component is interactive before any parameter work
useEffect(() => {
  const el = tableauRef.current;
  if (!el) return;

  const onFirstInteractive = async () => {
    console.log('✅ Tableau viz interactive');
    // Optional: sanity-check parameter definitions so we pass the right types
    try {
      const wb = await el.workbook;
      const params = await wb.getParametersAsync();
      console.table(params.map(p => ({ name: p.name, dataType: p.dataType, current: p.currentValue?.value })));
    } catch (e) {
      console.error('Param introspection failed:', e);
    }
  };

  el.addEventListener('firstinteractive', onFirstInteractive);
  return () => el.removeEventListener('firstinteractive', onFirstInteractive);
}, []);


  // Load SQLite database and flow data
  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        console.log('Loading SQL.js...');
        
        const SQL = await initSqlJs({
          locateFile: file => `/sql-wasm/${file}`
        });
        
        console.log('Loading database...');
        const dbResponse = await fetch('/grid_data.db');
        const buffer = await dbResponse.arrayBuffer();
        const database = new SQL.Database(new Uint8Array(buffer));
        
        setDb(database);
        console.log('Database loaded successfully!');
        setIsLoading(false);
      } catch (error) {
        console.error('Error loading data:', error);
        setIsLoading(false);
      }
    };

    loadData();

    return () => {
      if (db) {
        db.close();
      }
    };
  }, []);

  // Query database when parameters change
  useEffect(() => {
    if (!db) return;
    
    setCurrentPage(1);
    queryDatabase();
  }, [temperature, wind, month, timeOfDay, db]);

  const getFlowForLine = (lineName) => {
    // Hardcoded flow data from line_flows_nominal.csv
    const flows = {
      'L0': 79.17, 'L1': 79.17, 'L2': 22.45, 'L3': 66.69, 'L4': 66.69,
      'L5': 61.55, 'L6': 61.55, 'L7': 37.12, 'L8': 45.60, 'L9': 45.60,
      'L10': 39.31, 'L11': 30.34, 'L12': 36.65, 'L13': 36.65, 'L14': 36.65,
      'L15': 9.16, 'L16': 9.16, 'L17': 34.24, 'L18': 34.24, 'L19': 41.37,
      'L20': 62.56, 'L21': 62.56, 'L22': 62.56, 'L23': 18.44, 'L24': 14.05,
      'L25': 68.36, 'L26': 47.42, 'L27': 22.78, 'L28': 22.78, 'L29': 22.78,
      'L30': 37.98, 'L31': 33.18, 'L32': 33.18, 'L33': 3.96, 'L34': 24.72,
      'L35': 24.72, 'L36': 24.72, 'L37': 6.04, 'L38': 35.57, 'L39': 35.57,
      'L40': 26.45, 'L41': 15.84, 'L42': 12.02, 'L43': 6.63, 'L44': 18.68,
      'L45': 12.88, 'L46': 29.92, 'L47': 6.55, 'L48': 77.53, 'L49': 77.53,
      'L50': 77.53, 'L51': 77.53, 'L52': 3.40, 'L53': 36.16, 'L54': 25.39,
      'L55': 29.08, 'L56': 46.32, 'L57': 0.48, 'L58': 0.48, 'L59': 4.29,
      'L60': 4.29, 'L61': 29.43, 'L62': 8.57, 'L63': 64.96, 'L64': 64.96,
      'L65': 52.51, 'L66': 52.51, 'L67': 53.65, 'L68': 36.56, 'L69': 36.56,
      'L70': 33.37, 'L71': 12.79, 'L72': 32.42, 'L73': 23.08, 'L74': 18.66,
      'L75': 18.66, 'L76': 24.98
    };
    return flows[lineName] || 50; // Default if not found
  };

  const queryDatabase = () => {
    if (!db) return;

    try {
      console.log('Querying database:', { temperature, wind, month, timeOfDay });

      // JOIN query with buses to get voltage level
      const query = `
        SELECT 
          l.name,
          l.conductor,
          l.bus0_name as bus0,
          l.bus1_name as bus1,
          b.v_nom as voltage,
          MIN(r.RatingMVA_69) as RatingMVA_69,
          MIN(r.RatingMVA_138) as RatingMVA_138
        FROM lines l
        JOIN ratings r ON l.conductor = r.ConductorName
        JOIN buses b ON l.bus0 = b.name
        WHERE r.Temp BETWEEN ? AND ?
          AND r.WindSpeed BETWEEN ? AND ?
          AND r.Month = ?
          AND r.Hour = ?
        GROUP BY l.name, l.conductor, l.bus0_name, l.bus1_name, b.v_nom
        LIMIT 100
      `;

      const params = [
        temperature - 1, temperature + 1,
        wind - 10, wind + 10,
        month,
        timeOfDay
      ];

      const startTime = performance.now();
      const result = db.exec(query, params);
      const endTime = performance.now();
      
      console.log(`⚡ Query executed in ${(endTime - startTime).toFixed(2)}ms`);

      if (result.length === 0) {
        console.log('No data found');
        setGridData({
          maxStress: 0,
          firstLineToFail: 'No data',
          busConnection: '---',
          lines: []
        });
        return;
      }

      const rows = result[0].values;
      console.log('Query returned', rows.length, 'lines');

      const allLines = rows.map(row => {
        const [name, conductor, bus0, bus1, voltage, ratingMVA_69, ratingMVA_138] = row;
        
        // Use correct rating based on voltage level
        const ratingMVA = voltage === 69 ? ratingMVA_69 : ratingMVA_138;
        
        // Get actual flow from p0_nominal data (you'll need to load this)
        // For now using placeholder - replace with actual flow data
        const flowMVA = getFlowForLine(name);
        
        // Calculate loading: (actual flow / rating) * 100
        const loading = Math.round((flowMVA / ratingMVA) * 100);
        
        return {
          name,
          conductor,
          bus0,
          bus1,
          loading,
          ratingMVA: parseFloat(ratingMVA),
          flowMVA: parseFloat(flowMVA),
          voltage: parseFloat(voltage)
        };
      });

      const sortedLines = allLines.sort((a, b) => b.loading - a.loading);

      if (sortedLines.length > 0) {
        setGridData({
          maxStress: sortedLines[0].loading,
          firstLineToFail: sortedLines[0].name,
          busConnection: `${sortedLines[0].bus0} → ${sortedLines[0].bus1}`,
          lines: sortedLines
        });
      }
    } catch (error) {
      console.error('Database query error:', error);
    }
  };



  const getLoadingColor = (loading) => {
    if (loading >= 130) return 'text-red-600';
    if (loading >= 100) return 'text-amber-600';
    return 'text-emerald-600';
  };

  const getStatusColor = (loading) => {
    if (loading >= 130) return 'bg-red-50 text-red-700 border-red-200';
    if (loading >= 100) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  const getMonthName = (monthNum) => {
    return months[monthNum - 1] || 'Unknown';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">⚡</div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Loading Grid Data...</h2>
          <p className="text-slate-600">Initializing database</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-[1800px] mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-4xl font-bold text-slate-900">
                Dynamic Grid Stress Dashboard
              </h1>
              <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500 rounded-full">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                <span className="text-white font-medium text-xs">LIVE</span>
              </div>
              {gridData.lines.length > 0 && (
                <div className="px-3 py-1 bg-blue-500 rounded-full">
                  <span className="text-white font-medium text-xs">{gridData.lines.length} transmission lines</span>
                </div>
              )}
            </div>
            <p className="text-slate-600">
              Real-time thermal constraints monitoring under dynamic weather conditions
            </p>
          </div>
          <div className="text-right">
            <div className={`text-5xl font-bold ${getLoadingColor(gridData.maxStress)}`}>
              {gridData.maxStress}%
            </div>
            <div className="text-sm text-slate-500 font-medium">Grid Stress</div>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-6">
          {/* Left Controls Panel */}
          <div className="col-span-3 space-y-5">
            {/* Temperature Control */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Temperature</h3>
                <div className="px-3 py-1 bg-slate-100 rounded-lg">
                  <span className="text-slate-900 font-semibold">{temperature}°C</span>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 mb-2 font-medium">
                <span>5°C</span>
                <span>40°C</span>
              </div>
              <input
                type="range"
                min="5"
                max="40"
                step="1"
                value={temperature}
                onChange={(e) => setTemperature(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer slider-thumb"
              />
            </div>

            {/* Wind Control */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Wind Speed</h3>
                <div className="px-3 py-1 bg-slate-100 rounded-lg">
                  <span className="text-slate-900 font-semibold">{wind} ft/s</span>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 mb-2 font-medium">
                <span>0</span>
                <span>220 ft/s</span>
              </div>
              <input
                type="range"
                min="0"
                max="220"
                step="5"
                value={wind}
                onChange={(e) => setWind(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer slider-thumb"
              />
            </div>

            {/* Month Selector */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Month</h3>
              <div className="grid grid-cols-3 gap-2">
                {months.map((m, idx) => (
                  <button
                    key={m}
                    onClick={() => setMonth(idx + 1)}
                    className={`py-2 px-2 rounded-lg font-medium text-xs transition-all ${
                      month === idx + 1
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.slice(0, 3)}
                  </button>
                ))}
              </div>
              <div className="mt-3 text-center">
                <span className="text-xl font-semibold text-slate-900">{getMonthName(month)}</span>
              </div>
            </div>

            {/* Time of Day */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Time of Day</h3>
                <div className="px-3 py-1 bg-slate-100 rounded-lg">
                  <span className="text-slate-900 font-semibold">
                    {timeOfDay.toString().padStart(2, '0')}:00
                  </span>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 mb-2 font-medium">
                <span>00:00</span>
                <span>12:00</span>
                <span>23:00</span>
              </div>
              <input
                type="range"
                min="0"
                max="23"
                step="1"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer slider-thumb"
              />
              <div className="mt-2 text-center text-xs text-slate-600">
                {timeOfDay >= 6 && timeOfDay < 12 ? 'Morning' : 
                 timeOfDay >= 12 && timeOfDay < 18 ? 'Afternoon' :
                 timeOfDay >= 18 && timeOfDay < 21 ? 'Evening' : 'Night'}
              </div>
            </div>

            {/* Line Status Summary */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Line Status Summary</h3>
              
              <div className="space-y-3">
                {/* Critical Lines */}
                <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 bg-red-600 rounded-full"></div>
                    <span className="text-sm font-semibold text-red-900">Critical</span>
                  </div>
                  <div className="text-2xl font-bold text-red-600">
                    {gridData.lines.filter(l => l.loading >= 130).length}
                  </div>
                </div>

                {/* Caution Lines */}
                <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 bg-amber-500 rounded-full"></div>
                    <span className="text-sm font-semibold text-amber-900">Caution</span>
                  </div>
                  <div className="text-2xl font-bold text-amber-600">
                    {gridData.lines.filter(l => l.loading >= 100 && l.loading < 130).length}
                  </div>
                </div>

                {/* Nominal Lines */}
                <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 bg-emerald-500 rounded-full"></div>
                    <span className="text-sm font-semibold text-emerald-900">Nominal</span>
                  </div>
                  <div className="text-2xl font-bold text-emerald-600">
                    {gridData.lines.filter(l => l.loading < 100).length}
                  </div>
                </div>
              </div>

              {/* First Line to Fail */}
              {gridData.lines.filter(l => l.loading >= 100).length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-200">
                  <div className="text-xs text-slate-500 mb-1">First Line to Exceed Capacity</div>
                  <div className="font-semibold text-slate-900">{gridData.firstLineToFail}</div>
                  <div className="text-xs text-slate-600">{gridData.busConnection}</div>
                </div>
              )}
            </div>
          </div>

          {/* Main Content Area */}
          <div className="col-span-9 space-y-6">
            {/* Tableau Dashboard Integration */}
<div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
  <div className="bg-slate-900 px-6 py-4">
    <h3 className="text-xl font-semibold text-white">Grid Visualization</h3>
    <p className="text-slate-400 text-sm mt-1">
      Temp: {temperature}°C • Wind: {wind} ft/s • {getMonthName(month)} • {timeOfDay}:00
    </p>
  </div>

  {!tableauReady ? (
    <div className="p-6 text-slate-500">Loading visualization library…</div>
  ) : (
    <tableau-viz
      ref={tableauRef}
      id="tableauViz"
      src="https://us-east-1.online.tableau.com/t/wang15495-04bd137ab4/views/withpass/Map2?%3Aembed=y&%3AshowVizHome=no&%3Atoolbar=bottom&%3Atabs=no&Temp=39&WindSpeed=0&Month=7&Hour=12#4"
      token={tableauToken && tableauToken !== 'public' ? tableauToken : undefined}
      width="100%"
      height="600"
      toolbar="bottom"
      style={{ position: 'relative', backgroundColor: '#f8fafc', overflow: 'hidden' }}
    />
  )}
</div>

            {/* Overload Table */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="bg-slate-900 px-6 py-4">
                <h3 className="text-xl font-semibold text-white">Transmission Line Analysis</h3>
              </div>
              
              {/* Summary Stats */}
              <div className="px-6 py-6 bg-slate-50 border-b border-slate-200">
                <div className="grid grid-cols-3 gap-6">
                  <div className="text-center">
                    <div className="text-4xl font-bold text-slate-900">{gridData.lines.length}</div>
                    <div className="text-sm text-slate-600 mt-1 font-medium">Transmission Lines</div>
                  </div>
                  <div className="text-center">
                    <div className={`text-5xl font-bold ${getLoadingColor(gridData.maxStress)}`}>
                      {gridData.maxStress}%
                    </div>
                    <div className="text-sm text-slate-600 mt-1 font-medium">Max Line Stress</div>
                  </div>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-red-600">
                      {gridData.lines.filter(l => l.loading > 100).length}
                    </div>
                    <div className="text-sm text-slate-600 mt-1 font-medium">Overloaded Lines</div>
                  </div>
                </div>
              </div>

              {/* Line Details Table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Line Name
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Connection
                      </th>
                      <th className="px-6 py-3 text-center text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Flow / Rating
                      </th>
                      <th className="px-6 py-3 text-center text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Loading
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-200">
                    {gridData.lines.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="px-6 py-8 text-center text-slate-500">
                          Loading transmission line data...
                        </td>
                      </tr>
                    ) : (
                      gridData.lines
                        .slice((currentPage - 1) * linesPerPage, currentPage * linesPerPage)
                        .map((line, index) => (
                        <tr key={index} className="hover:bg-slate-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-2 h-2 rounded-full ${
                                line.loading >= 130 ? 'bg-red-600' :
                                line.loading >= 100 ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}></div>
                              <span className="font-semibold text-slate-900 text-sm">{line.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-xs text-slate-600">{line.bus0} → {line.bus1}</span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-slate-900">{line.flowMVA || 'N/A'} MVA</span>
                              <span className="text-xs text-slate-500">/ {line.ratingMVA?.toFixed(0) || 'N/A'} MVA</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(line.loading)}`}>
                              {line.loading >= 130 ? 'CRITICAL' :
                               line.loading >= 100 ? 'WARNING' : 'NORMAL'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-3">
                              <div className="w-32 bg-slate-200 rounded-full h-2">
                                <div
                                  className={`h-2 rounded-full transition-all duration-500 ${
                                    line.loading >= 130 ? 'bg-red-600' :
                                    line.loading >= 100 ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${Math.min(line.loading, 100)}%` }}
                                ></div>
                              </div>
                              <span className={`text-xl font-bold ${getLoadingColor(line.loading)} min-w-[70px]`}>
                                {line.loading}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {/* Pagination */}
                {gridData.lines.length > linesPerPage && (
                  <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                    <div className="text-sm text-slate-600">
                      Showing {((currentPage - 1) * linesPerPage) + 1} to {Math.min(currentPage * linesPerPage, gridData.lines.length)} of {gridData.lines.length} lines
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                          currentPage === 1
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                        }`}
                      >
                        Previous
                      </button>
                      <div className="flex gap-1">
                        {Array.from({ length: Math.ceil(gridData.lines.length / linesPerPage) }, (_, i) => i + 1)
                          .filter(page => {
                            const totalPages = Math.ceil(gridData.lines.length / linesPerPage);
                            return page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1;
                          })
                          .map((page, idx, arr) => {
                            const prevPage = arr[idx - 1];
                            const showEllipsis = prevPage && page - prevPage > 1;
                            
                            return (
                              <React.Fragment key={page}>
                                {showEllipsis && (
                                  <span className="px-3 py-2 text-slate-400">...</span>
                                )}
                                <button
                                  onClick={() => setCurrentPage(page)}
                                  className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                                    currentPage === page
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                                  }`}
                                >
                                  {page}
                                </button>
                              </React.Fragment>
                            );
                          })}
                      </div>
                      <button
                        onClick={() => setCurrentPage(p => Math.min(Math.ceil(gridData.lines.length / linesPerPage), p + 1))}
                        disabled={currentPage === Math.ceil(gridData.lines.length / linesPerPage)}
                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                          currentPage === Math.ceil(gridData.lines.length / linesPerPage)
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                        }`}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .slider-thumb::-webkit-slider-thumb {
          appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #1e293b;
          cursor: pointer;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          transition: all 0.2s;
        }
        .slider-thumb::-webkit-slider-thumb:hover {
          transform: scale(1.1);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }
        .slider-thumb::-moz-range-thumb {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #1e293b;
          cursor: pointer;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          border: none;
          transition: all 0.2s;
        }
        .slider-thumb::-moz-range-thumb:hover {
          transform: scale(1.1);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }
      `}</style>
    </div>  
  );
};

export default GridStressDashboard;