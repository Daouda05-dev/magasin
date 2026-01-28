const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(express.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const db = new sqlite3.Database('./magasin.db', (err) => {
  if (err) console.error("Erreur SQLite :", err.message);
  else console.log("Connexion réussie à SQLite (magasin.db)");
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS produits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    prix REAL NOT NULL,
    quantite INTEGER NOT NULL,
    categorie TEXT NOT NULL,
    date_ajout TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  db.get("SELECT COUNT(*) as total FROM produits", (err, row) => {
    if (row.total === 0) {
      const stmt = db.prepare("INSERT INTO produits (nom, prix, quantite, categorie) VALUES (?, ?, ?, ?)");
      const data = [
        ["Cahier 100 pages", 500, 50, "Fourniture"],
        ["Stylo bleu", 150, 100, "Fourniture"],
        ["Sac à dos", 15000, 20, "Accessoire"],
        ["Règle 30cm", 200, 0, "Fourniture"],
        ["Calculatrice scientifique", 8000, 15, "Électronique"],
        ["Crayon HB", 100, 200, "Fourniture"]
      ];
      data.forEach(d => stmt.run(d));
      stmt.finalize();
      console.log("Données de test insérées.");
    }
  });
});

function formatFCFA(n) {
  return new Intl.NumberFormat('fr-FR').format(n) + " FCFA";
}

app.get('/', (req, res) => {
  db.all("SELECT * FROM produits ORDER BY id DESC", (err, rows) => {
    res.render('index', { produits: rows, formatFCFA });
  });
});

app.get('/ajouter', (req, res) => {
  res.render('ajouter', { error: null, success: null, data: {} });
});

app.post('/produits', (req, res) => {
  const { nom, prix, quantite, categorie } = req.body;
  if (!nom || !prix || quantite === '' || !categorie) {
    return res.status(400).render('ajouter', { error: "Tous les champs sont obligatoires.", success: null, data: req.body });
  }
  if (prix <= 0) {
    return res.status(400).render('ajouter', { error: "Le prix doit être > 0.", success: null, data: req.body });
  }
  if (quantite < 0) {
    return res.status(400).render('ajouter', { error: "La quantité ne peut pas être négative.", success: null, data: req.body });
  }

  db.run("INSERT INTO produits (nom, prix, quantite, categorie) VALUES (?, ?, ?, ?)",
    [nom, prix, quantite, categorie],
    function () {
      res.render('ajouter', { error: null, success: `Produit ajouté avec succès (ID: ${this.lastID})`, data: {} });
    });
});

app.get('/modifier/:id', (req, res) => {
  db.get("SELECT * FROM produits WHERE id = ?", [req.params.id], (err, row) => {
    if (!row) return res.status(404).send("404 - Produit introuvable");
    res.render('modifier', { produit: row, error: null });
  });
});

app.post('/produits/:id/modifier', (req, res) => {
  const { nom, prix, quantite, categorie } = req.body;
  if (!nom || !prix || quantite === '' || !categorie) {
    return res.status(400).send("Champs invalides.");
  }

  db.run("UPDATE produits SET nom=?, prix=?, quantite=?, categorie=? WHERE id=?",
    [nom, prix, quantite, categorie, req.params.id],
    () => res.redirect('/'));
});

app.post('/produits/:id/supprimer', (req, res) => {
  db.get("SELECT quantite FROM produits WHERE id=?", [req.params.id], (err, row) => {
    if (row.quantite > 0) return res.status(400).send("Suppression interdite : stock > 0");
    db.run("DELETE FROM produits WHERE id=?", [req.params.id], () => res.redirect('/'));
  });
});

app.get('/recherche', (req, res) => {
  let sql = "SELECT * FROM produits WHERE 1=1";
  let params = [];

  if (req.query.categorie) { sql += " AND categorie=?"; params.push(req.query.categorie); }
  if (req.query.min) { sql += " AND prix>=?"; params.push(req.query.min); }
  if (req.query.max) { sql += " AND prix<=?"; params.push(req.query.max); }
  if (req.query.stock) { sql += " AND quantite>0"; }

  db.all(sql, params, (err, rows) => {
    res.render('recherche', { produits: rows, query: req.query, formatFCFA });
  });
});

app.get('/stats', (req, res) => {
  const sql = `
    SELECT 
      COUNT(*) total_produits,
      SUM(quantite) total_articles_en_stock,
      SUM(prix*quantite) valeur_stock_fcfa,
      ROUND(AVG(prix)) prix_moyen_fcfa,
      SUM(CASE WHEN quantite=0 THEN 1 ELSE 0 END) produits_rupture_stock
    FROM produits`;

  db.get(sql, (err, row) => {
    res.render('statistiques', { stats: row, formatFCFA });
  });
});

app.listen(3000, () => console.log("Serveur prêt sur http://localhost:3000"));