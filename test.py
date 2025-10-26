# csv_to_sqlite.py
import pandas as pd
import sqlite3

print("📂 Loading ratings CSV...")
ratings_df = pd.read_csv('public/conductor_ratings.csv')
print(f"✅ Loaded {len(ratings_df):,} rows")

print("📂 Loading lines CSV...")
lines_df = pd.read_csv('public/lines_data.csv')
print(f"✅ Loaded {len(lines_df):,} lines")

print("📂 Loading buses CSV...")
buses_df = pd.read_csv('public/buses.csv')
print(f"✅ Loaded {len(buses_df):,} buses")

print("📂 Loading line flows CSV...")
flows_df = pd.read_csv('public/line_flows_nominal.csv')
print(f"✅ Loaded {len(flows_df):,} flow records")

print("🗄️ Creating SQLite database...")
conn = sqlite3.connect('public/grid_data.db')

print("💾 Writing ratings table...")
ratings_df.to_sql('ratings', conn, if_exists='replace', index=False, chunksize=10000)

print("💾 Writing lines table...")
lines_df.to_sql('lines', conn, if_exists='replace', index=False, chunksize=1000)

print("💾 Writing buses table...")
buses_df.to_sql('buses', conn, if_exists='replace', index=False, chunksize=1000)

print("💾 Writing flows table...")
flows_df.to_sql('flows', conn, if_exists='replace', index=False, chunksize=1000)

print("⚡ Creating indexes for fast queries...")
conn.execute('CREATE INDEX idx_ratings_lookup ON ratings(Temp, WindSpeed, Month, Hour, ConductorName)')
conn.execute('CREATE INDEX idx_lines_conductor ON lines(conductor)')
conn.execute('CREATE INDEX idx_buses_name ON buses(name)')
conn.execute('CREATE INDEX idx_flows_line ON flows(name)')

conn.commit()
conn.close()

print("✅ Done! Database saved to public/grid_data.db")