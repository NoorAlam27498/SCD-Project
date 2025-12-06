// Removed dotenv; Docker passes env variables directly
const readline = require('readline');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('./events/logger'); // Optional event logger

// --- MongoDB Connection ---
const mongoUri = process.env.MONGO_URI; // Use env from Docker

if (!mongoUri) {
  console.error('MongoDB connection error: MONGO_URI not set');
  process.exit(1);
}

mongoose.connect(mongoUri)
  .then(() => console.log('MongoDB connected'))
  .catch(err => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });

// --- Schema & Model ---
const recordSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: String,
  value: String,
  created: { type: Date, default: Date.now },
  modified: { type: Date, default: Date.now },
});

const Record = mongoose.model('Record', recordSchema);

// --- CLI Setup ---
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// --- Helper Functions ---

const backupDir = path.join(__dirname, 'backups');
if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir);

async function backupVault() {
  const records = await Record.find({});
  const timestamp = new Date().toISOString().replace(/[:]/g, '-');
  const backupFile = path.join(backupDir, `backup_${timestamp}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(records, null, 2));
  console.log(`Backup created: ${backupFile}`);
}

async function addRecord(name, value) {
  const id = new mongoose.Types.ObjectId().toString();
  const record = new Record({ id, name, value });
  await record.save();
  console.log('✅ Record added!');
  await backupVault();
}

async function listRecords() {
  const records = await Record.find({});
  if (records.length === 0) console.log('No records found.');
  else records.forEach(r => console.log(`ID: ${r.id} | Name: ${r.name} | Value: ${r.value} | Created: ${r.created.toISOString()}`));
}

async function updateRecord(id, name, value) {
  const record = await Record.findOne({ id });
  if (!record) console.log('❌ Record not found.');
  else {
    record.name = name;
    record.value = value;
    record.modified = new Date();
    await record.save();
    console.log('✅ Record updated!');
  }
}

async function deleteRecord(id) {
  const result = await Record.deleteOne({ id });
  console.log(result.deletedCount ? '🗑️ Record deleted!' : '❌ Record not found.');
  if (result.deletedCount) await backupVault();
}

// --- New Features ---

async function searchRecords() {
  rl.question('Enter search keyword: ', async keyword => {
    const regex = new RegExp(keyword, 'i');
    const records = await Record.find({ $or: [{ id: regex }, { name: regex }] });
    if (records.length === 0) console.log('No records found.');
    else {
      console.log(`Found ${records.length} matching record(s):`);
      records.forEach((r, i) => {
        console.log(`${i+1}. ID: ${r.id} | Name: ${r.name} | Created: ${r.created.toISOString().split('T')[0]}`);
      });
    }
    menu();
  });
}

async function sortRecords() {
  rl.question('Choose field to sort by (Name/Created): ', async field => {
    field = field.toLowerCase();
    if (!['name', 'created'].includes(field)) return menu();
    rl.question('Choose order (Ascending/Descending): ', async order => {
      order = order.toLowerCase();
      if (!['ascending', 'descending'].includes(order)) return menu();
      const records = await Record.find({});
      records.sort((a,b) => {
        let valA = field === 'name' ? a.name.toLowerCase() : a.created;
        let valB = field === 'name' ? b.name.toLowerCase() : b.created;
        if (valA < valB) return order === 'ascending' ? -1 : 1;
        if (valA > valB) return order === 'ascending' ? 1 : -1;
        return 0;
      });
      console.log('Sorted Records:');
      records.forEach((r, i) => console.log(`${i+1}. ID: ${r.id} | Name: ${r.name} | Created: ${r.created.toISOString().split('T')[0]}`));
      menu();
    });
  });
}

async function exportData() {
  const records = await Record.find({});
  const exportFile = path.join(__dirname, 'export.txt');
  const now = new Date().toISOString();
  let content = `Vault Export - ${now}\nTotal Records: ${records.length}\nFile: export.txt\n\n`;
  records.forEach((r, i) => {
    content += `${i+1}. ID: ${r.id} | Name: ${r.name} | Value: ${r.value} | Created: ${r.created.toISOString()}\n`;
  });
  fs.writeFileSync(exportFile, content);
  console.log(`✅ Data exported successfully to ${exportFile}`);
}

async function viewStatistics() {
  const records = await Record.find({});
  if (records.length === 0) return menu();
  const total = records.length;
  const lastModified = records.reduce((latest, r) => r.modified > latest ? r.modified : latest, records[0].modified);
  const longestName = records.reduce((longest, r) => r.name.length > longest.length ? r.name : longest, '');
  const createdDates = records.map(r => r.created);
  const earliest = new Date(Math.min(...createdDates));
  const latest = new Date(Math.max(...createdDates));

  console.log(`Vault Statistics:
--------------------------
Total Records: ${total}
Last Modified: ${lastModified.toISOString()}
Longest Name: ${longestName} (${longestName.length} characters)
Earliest Record: ${earliest.toISOString().split('T')[0]}
Latest Record: ${latest.toISOString().split('T')[0]}
`);
}

// --- CLI Menu ---
function menu() {
  console.log(`
===== NodeVault =====
1. Add Record
2. List Records
3. Update Record
4. Delete Record
6. Search Records
7. Sort Records
8. Export Data
9. View Vault Statistics
5. Exit
=====================
  `);

  rl.question('Choose option: ', async ans => {
    switch (ans.trim()) {
      case '1':
        rl.question('Enter name: ', async name => {
          rl.question('Enter value: ', async value => {
            await addRecord(name, value);
            menu();
          });
        });
        break;
      case '2':
        await listRecords();
        menu();
        break;
      case '3':
        rl.question('Enter record ID to update: ', async id => {
          rl.question('New name: ', async name => {
            rl.question('New value: ', async value => {
              await updateRecord(id, name, value);
              menu();
            });
          });
        });
        break;
      case '4':
        rl.question('Enter record ID to delete: ', async id => {
          await deleteRecord(id);
          menu();
        });
        break;
      case '6':
        await searchRecords();
        break;
      case '7':
        await sortRecords();
        break;
      case '8':
        await exportData();
        menu();
        break;
      case '9':
        await viewStatistics();
        menu();
        break;
      case '5':
        console.log('👋 Exiting NodeVault...');
        rl.close();
        mongoose.connection.close();
        break;
      default:
        console.log('Invalid option.');
        menu();
    }
  });
}

menu();

