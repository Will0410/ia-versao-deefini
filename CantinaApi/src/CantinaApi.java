// Salvar como CantinaApi.java
// Dependências: javalin-4.6.9, jackson-databind, h2, jbcrypt

import io.javalin.Javalin;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.mindrot.jbcrypt.BCrypt;

import java.sql.*;
import java.util.*;

public class CantinaApi {

    private static Connection conn;
    private static final ObjectMapper M = new ObjectMapper();

    public static void main(String[] args) throws Exception {
        // Conectar H2
        Class.forName("org.h2.Driver");
        new java.io.File("banco").mkdirs();
        conn = DriverManager.getConnection("jdbc:h2:file:./banco/cantina;AUTO_SERVER=TRUE", "sa", "");

        criarTabelasSeNaoExistem();

        // Inicia Javalin 4.6
        Javalin app = Javalin.create().start(7000);

        // ================= LOGIN =================
        app.post("/login", ctx -> {
            Map<String, String> body = M.readValue(ctx.body(), Map.class);
            String usuario = body.get("usuario");
            String senha = body.get("senha");
            if (usuario == null || senha == null) {
                ctx.status(400).result("usuario and senha required");
                return;
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT id, nome, is_admin, senha FROM funcionario WHERE usuario = ?")) {
                ps.setString(1, usuario);
                ResultSet rs = ps.executeQuery();
                if (rs.next()) {
                    String hash = rs.getString("senha");
                    if (BCrypt.checkpw(senha, hash)) {
                        ObjectNode out = M.createObjectNode();
                        out.put("id", rs.getInt("id"));
                        out.put("nome", rs.getString("nome"));
                        out.put("is_admin", rs.getInt("is_admin"));
                        ctx.json(out);
                    } else ctx.status(401).result("unauthorized");
                } else ctx.status(401).result("unauthorized");
            } catch (SQLException ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        // ================= FUNCIONARIO =================
        app.post("/staff", ctx -> {
            Map<String, Object> b = M.readValue(ctx.body(), Map.class);
            String usuario = (String) b.get("usuario");
            String senha = (String) b.get("senha");
            String nome = (String) b.get("nome");
            int isAdmin = b.get("is_admin") == null ? 0 : ((Number) b.get("is_admin")).intValue();
            if (usuario == null || senha == null || nome == null) {
                ctx.status(400).result("usuario, senha, nome required");
                return;
            }
            String hash = BCrypt.hashpw(senha, BCrypt.gensalt());
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO funcionario(usuario, senha, nome, is_admin) VALUES(?,?,?,?)")) {
                ps.setString(1, usuario);
                ps.setString(2, hash);
                ps.setString(3, nome);
                ps.setInt(4, isAdmin);
                ps.executeUpdate();
                ctx.status(201).result("created");
            } catch (SQLException ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        
        // ================= PRODUTOS =================
        app.get("/products", ctx -> {
            List<ObjectNode> list = new ArrayList<>();
            try (Statement st = conn.createStatement()) {
                ResultSet rs = st.executeQuery(
                        "SELECT id,nome,tipo,preco,quantidade,validade FROM produto ORDER BY nome");
                while (rs.next()) {
                    ObjectNode n = M.createObjectNode();
                    n.put("id", rs.getInt("id"));
                    n.put("nome", rs.getString("nome"));
                    n.put("tipo", rs.getString("tipo"));
                    n.put("preco", rs.getDouble("preco"));
                    n.put("quantidade", rs.getInt("quantidade"));
                    java.sql.Date v = rs.getDate("validade");
                    n.put("validade", v == null ? null : v.toString());
                    list.add(n);
                }
                ctx.json(list);
            } catch (SQLException ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        app.post("/products", ctx -> {
            Map<String, Object> b = M.readValue(ctx.body(), Map.class);
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO produto(nome,tipo,preco,quantidade,validade) VALUES(?,?,?,?,?)")) {
                ps.setString(1, (String) b.get("nome"));
                ps.setString(2, (String) b.get("tipo"));
                ps.setDouble(3, ((Number) b.get("preco")).doubleValue());
                ps.setInt(4, ((Number) b.get("quantidade")).intValue());
                if (b.get("validade") != null) ps.setDate(5, java.sql.Date.valueOf((String) b.get("validade")));
                else ps.setNull(5, Types.DATE);
                ps.executeUpdate();
                ctx.status(201).result("created");
            } catch (Exception ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        app.put("/products/:id", ctx -> {
            int id = Integer.parseInt(ctx.pathParam("id"));
            Map<String, Object> b = M.readValue(ctx.body(), Map.class);
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE produto SET nome=?, tipo=?, preco=?, quantidade=?, validade=? WHERE id=?")) {
                ps.setString(1, (String) b.get("nome"));
                ps.setString(2, (String) b.get("tipo"));
                ps.setDouble(3, ((Number) b.get("preco")).doubleValue());
                ps.setInt(4, ((Number) b.get("quantidade")).intValue());
                if (b.get("validade") != null) ps.setDate(5, java.sql.Date.valueOf((String) b.get("validade")));
                else ps.setNull(5, Types.DATE);
                ps.setInt(6, id);
                int aff = ps.executeUpdate();
                if (aff > 0) ctx.status(200).result("updated");
                else ctx.status(404).result("not found");
            } catch (Exception ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        app.delete("/products/:id", ctx -> {
            int id = Integer.parseInt(ctx.pathParam("id"));
            try (PreparedStatement ps = conn.prepareStatement("DELETE FROM produto WHERE id = ?")) {
                ps.setInt(1, id);
                int aff = ps.executeUpdate();
                if (aff > 0) ctx.status(200).result("deleted");
                else ctx.status(404).result("not found");
            } catch (Exception ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        // ================= CLIENTES =================
        app.get("/clients", ctx -> {
            List<ObjectNode> list = new ArrayList<>();
            try (Statement st = conn.createStatement()) {
                ResultSet rs = st.executeQuery("SELECT id,nome FROM cliente ORDER BY nome");
                while (rs.next()) {
                    ObjectNode n = M.createObjectNode();
                    n.put("id", rs.getInt("id"));
                    n.put("nome", rs.getString("nome"));
                    list.add(n);
                }
                ctx.json(list);
            } catch (SQLException ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        app.post("/clients", ctx -> {
            Map<String, Object> b = M.readValue(ctx.body(), Map.class);
            try (PreparedStatement ps = conn.prepareStatement("INSERT INTO cliente(nome) VALUES(?)")) {
                ps.setString(1, (String) b.get("nome"));
                ps.executeUpdate();
                ctx.status(201).result("created");
            } catch (Exception ex) {
                ctx.status(500).result(ex.getMessage());
            }
        });

        System.out.println("Cantina API started at http://localhost:7000");
        System.out.println("Endpoints: /login, /staff, /products, /clients");
    }

    // -------------------- Helpers --------------------
    private static void criarTabelasSeNaoExistem() throws SQLException {
        try (Statement st = conn.createStatement()) {
            st.execute("""
                CREATE TABLE IF NOT EXISTS funcionario (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    usuario VARCHAR(50) UNIQUE,
                    senha VARCHAR(255),
                    nome VARCHAR(100),
                    is_admin INT DEFAULT 0
                )
            """);
            st.execute("""
                CREATE TABLE IF NOT EXISTS produto (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    nome VARCHAR(150),
                    tipo VARCHAR(30),
                    preco DOUBLE,
                    quantidade INT,
                    validade DATE
                )
            """);
            st.execute("""
                CREATE TABLE IF NOT EXISTS cliente (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    nome VARCHAR(200)
                )
            """);
        }
    }
}
