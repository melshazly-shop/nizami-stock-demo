-- نظامي ستوك: stage 1 schema (SQLite, node:sqlite). Stock = sum of movements.
CREATE TABLE locations(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN('warehouse','branch')),active INT DEFAULT 1,off_day INTEGER);
CREATE TABLE users(id TEXT PRIMARY KEY,username TEXT UNIQUE,name TEXT,role TEXT CHECK(role IN('owner','manager','cashier')),pin_hash TEXT,location_id TEXT,active INT DEFAULT 1,employee_id TEXT);
CREATE TABLE suppliers(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT DEFAULT 'factory',phone TEXT,note TEXT);
CREATE TABLE products(id TEXT PRIMARY KEY,name TEXT,code TEXT,category TEXT,cost REAL,price REAL,supplier_id TEXT,image TEXT,unit TEXT,archived INT DEFAULT 0);
CREATE TABLE variants(id TEXT PRIMARY KEY,product_id TEXT,size TEXT,color TEXT,barcode TEXT UNIQUE,min_qty INT DEFAULT 2);
-- every stock change is one row; qty is signed
CREATE TABLE moves(id INTEGER PRIMARY KEY AUTOINCREMENT,ts TEXT,location_id TEXT,variant_id TEXT,qty INT,
  kind TEXT CHECK(kind IN('receipt','sale','return_in','transfer_out','transfer_in','count_adj','writeoff','defect_in','supplier_return','opening','emp_out')),
  doc_type TEXT,doc_id TEXT,supplier_id TEXT,user_id TEXT,reason TEXT,cost REAL);
CREATE INDEX mv_loc_var ON moves(location_id,variant_id);
CREATE TABLE sales(id TEXT PRIMARY KEY,no INT,cuid TEXT UNIQUE,ts TEXT,location_id TEXT,user_id TEXT,total REAL,discount REAL,paid REAL,pay TEXT,ref_sale TEXT,offline INT);
CREATE TABLE sale_lines(sale_id TEXT,variant_id TEXT,qty INT,price REAL,cost REAL,defect INT DEFAULT 0);
CREATE INDEX sales_ts ON sales(ts);
CREATE INDEX sales_loc_ts ON sales(location_id,ts);
CREATE INDEX sales_user_ts ON sales(user_id,ts);
CREATE INDEX sales_no ON sales(no);
CREATE INDEX sales_total ON sales(total);
CREATE INDEX sale_lines_sale ON sale_lines(sale_id);
CREATE TABLE transfers(id TEXT PRIMARY KEY,no INT,ts TEXT,from_loc TEXT,to_loc TEXT,status TEXT,user_id TEXT);
CREATE TABLE audit(id INTEGER PRIMARY KEY AUTOINCREMENT,ts TEXT,user_id TEXT,action TEXT,detail TEXT);
-- stage 2 (not built yet): supplier_invoices, supplier_payments, cash_journal, expenses
-- stage 3: employees, attendance, payroll_items
CREATE TABLE receipts(id TEXT PRIMARY KEY,no INT,ts TEXT,location_id TEXT,supplier_id TEXT,user_id TEXT,note TEXT);

CREATE TABLE supplier_txn(id TEXT PRIMARY KEY,ts TEXT,supplier_id TEXT,kind TEXT CHECK(kind IN('invoice','payment','credit')),amount REAL,ref TEXT,note TEXT,method TEXT,user_id TEXT,location_id TEXT);
CREATE INDEX st_sup ON supplier_txn(supplier_id,ts);
CREATE TABLE expenses(id TEXT PRIMARY KEY,ts TEXT,location_id TEXT,category TEXT,amount REAL,note TEXT,user_id TEXT);

CREATE TABLE employees(id TEXT PRIMARY KEY,name TEXT,code TEXT UNIQUE,location_id TEXT,job TEXT,salary REAL DEFAULT 0,hire_date TEXT,active INT DEFAULT 1,shift_start TEXT,shift_end TEXT,base REAL);
CREATE TABLE attendance(emp_id TEXT,date TEXT,in_time TEXT,out_time TEXT,punches INT,leave INT NOT NULL DEFAULT 0,note TEXT,PRIMARY KEY(emp_id,date));
CREATE TABLE emp_log(id INTEGER PRIMARY KEY AUTOINCREMENT,ts TEXT,emp_id TEXT,date TEXT,action TEXT,detail TEXT,by_user TEXT);
CREATE TABLE pay_items(id TEXT PRIMARY KEY,emp_id TEXT,month TEXT,kind TEXT CHECK(kind IN('advance','bonus','penalty','withdrawal')),amount REAL,note TEXT,ts TEXT,user_id TEXT,date TEXT);

-- stage 4: customers + آجل ledger
CREATE TABLE customers(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT,note TEXT,active INT DEFAULT 1);
CREATE TABLE cust_txn(id TEXT PRIMARY KEY,ts TEXT,customer_id TEXT,kind TEXT CHECK(kind IN('sale','payment')),amount REAL,ref TEXT,note TEXT,method TEXT,user_id TEXT,location_id TEXT);
CREATE INDEX ct_cust ON cust_txn(customer_id,ts);

-- stage 5: seasonal promos + seller commissions
CREATE TABLE promos(id TEXT PRIMARY KEY,name TEXT NOT NULL,pct REAL NOT NULL,from_d TEXT,to_d TEXT,category TEXT,active INT DEFAULT 1,note TEXT);
CREATE TABLE comm(user_id TEXT PRIMARY KEY,pct REAL DEFAULT 0);

-- stage 6: cash drawer shifts (تقفيل اليوم بعدّ عمياء)
CREATE TABLE shifts(id TEXT PRIMARY KEY,location_id TEXT,user_id TEXT,opened_at TEXT,closed_at TEXT,opening REAL DEFAULT 0,counted REAL,expected REAL,diff REAL,status TEXT DEFAULT 'open' CHECK(status IN('open','closed')));

-- سطور فواتير الشراء اليدوية (الفاتورة اليدوية مش بتزود المخزن، دخول المخزن من إذن الاستلام بس)
CREATE TABLE supplier_inv_lines(id INTEGER PRIMARY KEY AUTOINCREMENT,txn_id TEXT,variant_id TEXT,name TEXT,qty REAL,cost REAL);
CREATE INDEX sil_txn ON supplier_inv_lines(txn_id);

-- فهارس قوائم الشاشات (بتتعمل بعد كل الجداول)
CREATE INDEX expenses_ts ON expenses(ts);
CREATE INDEX expenses_loc_ts ON expenses(location_id,ts);
CREATE INDEX cust_txn_ts ON cust_txn(ts);
CREATE INDEX supplier_txn_ts ON supplier_txn(ts);
