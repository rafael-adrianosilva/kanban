const express = require('express');
const cors = require('cors');
const db = require('./database'); // Firestore
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;

// O segredo do JWT NUNCA deve ficar no código. Configure JWT_SECRET na Vercel.
const JWT_SECRET = process.env.JWT_SECRET || (process.env.VERCEL ? null : 'dev_only_inseguro_troque_em_producao');
if (!JWT_SECRET) {
    console.error('[ERRO] JWT_SECRET não configurado. Defina a variável de ambiente JWT_SECRET na Vercel e faça um Redeploy.');
} else if (!process.env.JWT_SECRET) {
    console.warn('[AVISO] Usando JWT_SECRET de desenvolvimento. Defina JWT_SECRET antes de publicar.');
}

// Fuso usado para calcular "hoje", atrasos e histórico.
const APP_TZ = process.env.APP_TZ || 'America/Sao_Paulo';

const PRIORIDADES = ['urgente', 'media', 'baixa'];
const STATUS = ['pendente', 'concluida'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SENHA_MIN = 6;

app.set('trust proxy', 1); // necessário atrás do proxy da Vercel para req.ip
app.use(cors());
app.use(express.json({ limit: '100kb' }));

// Sem segredo não dá para emitir nem validar logins: responde com erro claro em vez de derrubar o servidor
app.use((req, res, next) => {
    if (!JWT_SECRET) {
        return res.status(500).json({ error: 'Servidor sem JWT_SECRET configurado. Defina a variável na Vercel e faça um Redeploy.' });
    }
    next();
});

app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.path}`);
    next();
});

/* --- HELPERS --- */

const normalizarEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

// Data local (AAAA-MM-DD) no fuso da aplicação
const dataLocal = (date = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

// Converte um ISO (UTC) salvo no banco para a data local
const isoParaDataLocal = (iso) => {
    if (!iso) return null;
    const d = new Date(iso);
    return isNaN(d) ? null : dataLocal(d);
};

// data_limite é salvo como horário local "AAAA-MM-DD HH:mm" (ou só "AAAA-MM-DD")
const prazoData = (dataLimite) => (typeof dataLimite === 'string' ? dataLimite.slice(0, 10) : null);

const normalizarDataLimite = (valor) => {
    if (valor === null || valor === '' || valor === undefined) return null;
    if (typeof valor !== 'string') return undefined;
    const v = valor.trim().replace('T', ' ');
    if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(v)) return undefined;
    return v;
};

const normalizarTags = (tags) => {
    if (tags === undefined) return undefined;
    if (!Array.isArray(tags)) return null;
    const limpas = tags
        .filter(t => typeof t === 'string')
        .map(t => t.trim().slice(0, 30))
        .filter(Boolean);
    return [...new Set(limpas)].slice(0, 15);
};

// Rate limit simples em memória para o login (por IP + e-mail)
const tentativasLogin = new Map();
const LIMITE_TENTATIVAS = 10;
const JANELA_MS = 15 * 60 * 1000;
const loginBloqueado = (chave) => {
    const agora = Date.now();
    const reg = tentativasLogin.get(chave);
    if (!reg || agora - reg.inicio > JANELA_MS) return false;
    return reg.qtd >= LIMITE_TENTATIVAS;
};
const registrarFalhaLogin = (chave) => {
    const agora = Date.now();
    const reg = tentativasLogin.get(chave);
    if (!reg || agora - reg.inicio > JANELA_MS) tentativasLogin.set(chave, { qtd: 1, inicio: agora });
    else reg.qtd++;
};

const gerarToken = (usuario) => jwt.sign({ id: usuario.id, email: usuario.email }, JWT_SECRET, { expiresIn: '24h' });

const categoriaPermitida = async (categoriaId, usuarioId) => {
    if (categoriaId === null) return true;
    if (typeof categoriaId !== 'string' || !categoriaId) return false;
    const doc = await db.collection('categorias').doc(categoriaId).get();
    if (!doc.exists) return false;
    const dono = doc.data().usuario_id;
    return dono === null || dono === undefined || dono === usuarioId;
};

// Garante que as categorias padrão do sistema existam
const inicializarCategoriasSistema = async () => {
    const categoriasPadrao = [
        { nome: 'Trabalho', cor: '#3b82f6' },
        { nome: 'Pessoal', cor: '#10b981' },
        { nome: 'Estudos', cor: '#f59e0b' },
        { nome: 'Casa', cor: '#ef4444' },
        { nome: 'Reunião', cor: '#8b5cf6' }
    ];

    try {
        const snapshot = await db.collection('categorias').where('usuario_id', '==', null).get();
        const existentes = new Set(snapshot.docs.map(d => d.data().nome));
        for (const cat of categoriasPadrao) {
            if (!existentes.has(cat.nome)) {
                await db.collection('categorias').add({ ...cat, usuario_id: null, criado_em: new Date().toISOString() });
                console.log(`Categoria de sistema criada: ${cat.nome}`);
            }
        }
    } catch (error) {
        console.error('Erro ao inicializar categorias do sistema:', error);
    }
};

inicializarCategoriasSistema();

const autenticarToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ erro: 'Token não fornecido' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(401).json({ erro: 'Sessão expirada. Faça login novamente.' });
        req.usuarioId = user.id;
        next();
    });
};

/* --- ENDPOINTS DE AUTENTICAÇÃO E PERFIL --- */

app.post('/auth/registro', async (req, res) => {
    const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
    const email = normalizarEmail(req.body.email);
    const { senha } = req.body;

    if (!nome || !email || !senha) return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios' });
    if (nome.length > 80) return res.status(400).json({ erro: 'Nome muito longo' });
    if (!EMAIL_REGEX.test(email)) return res.status(400).json({ erro: 'E-mail inválido' });
    if (typeof senha !== 'string' || senha.length < SENHA_MIN) return res.status(400).json({ erro: `A senha deve ter pelo menos ${SENHA_MIN} caracteres` });

    try {
        const userSnapshot = await db.collection('usuarios').where('email', '==', email).get();
        if (!userSnapshot.empty) {
            return res.status(400).json({ erro: 'E-mail já está em uso' });
        }

        const hash = await bcrypt.hash(senha, 10);
        const avatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(nome)}&radius=50&backgroundColor=6366f1`;

        const userRef = await db.collection('usuarios').add({
            nome,
            email,
            senha: hash,
            foto_avatar: avatar,
            criado_em: new Date().toISOString()
        });

        res.status(201).json({ id: userRef.id, email, nome });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro interno no servidor' });
    }
});

app.post('/auth/login', async (req, res) => {
    const email = normalizarEmail(req.body.email);
    const { senha } = req.body;
    if (!email || typeof senha !== 'string' || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha' });

    const chave = `${req.ip}|${email}`;
    if (loginBloqueado(chave)) return res.status(429).json({ erro: 'Muitas tentativas. Tente novamente em alguns minutos.' });

    try {
        const userSnapshot = await db.collection('usuarios').where('email', '==', email).get();
        const usuarioDoc = userSnapshot.empty ? null : userSnapshot.docs[0];
        const usuario = usuarioDoc ? { id: usuarioDoc.id, ...usuarioDoc.data() } : null;

        const senhaValida = usuario && usuario.senha ? await bcrypt.compare(senha, usuario.senha) : false;
        if (!senhaValida) {
            registrarFalhaLogin(chave);
            return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
        }

        tentativasLogin.delete(chave);
        const token = gerarToken(usuario);
        res.status(200).json({ token, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, foto: usuario.foto_avatar } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao realizar login' });
    }
});

app.post('/auth/google', async (req, res) => {
    const { token: googleToken } = req.body;
    const { admin } = require('./firebase');
    if (!googleToken) return res.status(400).json({ erro: 'Token do Google ausente' });

    try {
        const decodedToken = await admin.auth().verifyIdToken(googleToken);
        const email = normalizarEmail(decodedToken.email);
        if (!email || decodedToken.email_verified === false) {
            return res.status(401).json({ erro: 'E-mail do Google não verificado' });
        }
        const name = decodedToken.name || email.split('@')[0];
        const picture = decodedToken.picture;

        const userSnapshot = await db.collection('usuarios').where('email', '==', email).get();
        let usuario;

        if (userSnapshot.empty) {
            const foto = picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;
            const userRef = await db.collection('usuarios').add({
                nome: name,
                email,
                foto_avatar: foto,
                criado_em: new Date().toISOString(),
                googleUser: true
            });
            usuario = { id: userRef.id, nome: name, email, foto_avatar: foto, googleUser: true };
        } else {
            const usuarioDoc = userSnapshot.docs[0];
            usuario = { id: usuarioDoc.id, ...usuarioDoc.data() };
        }

        const token = gerarToken(usuario);
        res.status(200).json({ token, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, foto: usuario.foto_avatar } });
    } catch (error) {
        console.error('Erro Google Auth:', error);
        res.status(401).json({ erro: 'Token do Google inválido ou expirado' });
    }
});

app.get('/auth/me', autenticarToken, async (req, res) => {
    try {
        const userDoc = await db.collection('usuarios').doc(req.usuarioId).get();
        if (!userDoc.exists) return res.status(404).json({ erro: 'Perfil não encontrado' });
        const data = userDoc.data();
        const usuario = {
            id: userDoc.id,
            ...data,
            temSenha: !!data.senha,
            googleUser: data.googleUser === true
        };
        delete usuario.senha;
        res.status(200).json(usuario);
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao buscar perfil' });
    }
});

app.post('/auth/me/primeira-senha', autenticarToken, async (req, res) => {
    const { nova_senha } = req.body;
    if (typeof nova_senha !== 'string' || nova_senha.length < SENHA_MIN) {
        return res.status(400).json({ erro: `A senha deve ter pelo menos ${SENHA_MIN} caracteres` });
    }

    try {
        const userDoc = await db.collection('usuarios').doc(req.usuarioId).get();
        if (!userDoc.exists) return res.status(404).json({ erro: 'Usuário não encontrado' });

        const userData = userDoc.data();
        if (!userData.googleUser) {
            return res.status(403).json({ erro: 'Apenas usuários Google podem criar uma senha inicial.' });
        }
        if (userData.senha) {
            return res.status(400).json({ erro: 'Você já possui uma senha.' });
        }

        const hash = await bcrypt.hash(nova_senha, 10);
        await db.collection('usuarios').doc(req.usuarioId).update({ senha: hash });
        res.status(200).json({ mensagem: 'Senha criada com sucesso!' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao criar senha' });
    }
});

app.put('/auth/me/avatar', autenticarToken, async (req, res) => {
    const { foto_avatar } = req.body;
    if (typeof foto_avatar !== 'string' || !foto_avatar) return res.status(400).json({ erro: 'Avatar URL é obrigatório' });

    // Aceita apenas URLs https (evita esquemas como javascript: ou data:)
    let url;
    try { url = new URL(foto_avatar); } catch { return res.status(400).json({ erro: 'URL de avatar inválida' }); }
    if (url.protocol !== 'https:' || foto_avatar.length > 500) return res.status(400).json({ erro: 'URL de avatar inválida' });

    try {
        await db.collection('usuarios').doc(req.usuarioId).update({ foto_avatar });
        res.status(200).json({ mensagem: 'Identidade atualizada com sucesso', foto_avatar });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao atualizar avatar' });
    }
});

app.put('/auth/me/email', autenticarToken, async (req, res) => {
    const email = normalizarEmail(req.body.email);
    if (!email) return res.status(400).json({ erro: 'E-mail é obrigatório' });
    if (!EMAIL_REGEX.test(email)) return res.status(400).json({ erro: 'E-mail inválido' });

    try {
        const userSnapshot = await db.collection('usuarios').where('email', '==', email).get();
        const emUsoPorOutro = userSnapshot.docs.some(d => d.id !== req.usuarioId);
        if (emUsoPorOutro) return res.status(400).json({ erro: 'E-mail indisponível' });

        await db.collection('usuarios').doc(req.usuarioId).update({ email });
        res.status(200).json({ mensagem: 'E-mail atualizado com sucesso', email });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao atualizar e-mail' });
    }
});

app.put('/auth/me/senha', autenticarToken, async (req, res) => {
    const { senha_atual, nova_senha } = req.body;
    if (!senha_atual || !nova_senha) return res.status(400).json({ erro: 'Forneça a senha atual e a nova' });
    if (typeof nova_senha !== 'string' || nova_senha.length < SENHA_MIN) {
        return res.status(400).json({ erro: `A nova senha deve ter pelo menos ${SENHA_MIN} caracteres` });
    }

    try {
        const userDoc = await db.collection('usuarios').doc(req.usuarioId).get();
        if (!userDoc.exists) return res.status(404).json({ erro: 'Usuário não encontrado' });

        const userData = userDoc.data();
        if (!userData.senha) return res.status(400).json({ erro: 'Sua conta ainda não possui senha. Crie uma primeiro.' });

        const senhaValida = await bcrypt.compare(String(senha_atual), userData.senha);
        if (!senhaValida) return res.status(401).json({ erro: 'Senha atual incorreta' });

        const hash = await bcrypt.hash(nova_senha, 10);
        await db.collection('usuarios').doc(req.usuarioId).update({ senha: hash });
        res.status(200).json({ mensagem: 'Senha alterada com sucesso!' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao trocar senha' });
    }
});

/* --- CATEGORIAS --- */

app.get('/categorias', autenticarToken, async (req, res) => {
    try {
        const [snapshotUser, snapshotSystem] = await Promise.all([
            db.collection('categorias').where('usuario_id', '==', req.usuarioId).get(),
            db.collection('categorias').where('usuario_id', '==', null).get()
        ]);

        const categoriasUser = snapshotUser.docs.map(doc => ({ id: doc.id, ...doc.data(), sistema: false }));
        const categoriasSystem = snapshotSystem.docs.map(doc => ({ id: doc.id, ...doc.data(), sistema: true }));

        const todas = [...categoriasSystem, ...categoriasUser];
        todas.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

        res.status(200).json(todas);
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao buscar categorias' });
    }
});

app.post('/categorias', autenticarToken, async (req, res) => {
    const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
    const { cor } = req.body;
    if (!nome || !cor) return res.status(400).json({ erro: 'Nome e Cor são obrigatórios' });
    if (nome.length > 40) return res.status(400).json({ erro: 'Nome muito longo (máx. 40 caracteres)' });
    if (typeof cor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(cor)) return res.status(400).json({ erro: 'Cor inválida' });

    try {
        const [snapshotUser, snapshotSystem] = await Promise.all([
            db.collection('categorias').where('usuario_id', '==', req.usuarioId).get(),
            db.collection('categorias').where('usuario_id', '==', null).get()
        ]);
        const nomeLower = nome.toLocaleLowerCase('pt-BR');
        const duplicada = [...snapshotUser.docs, ...snapshotSystem.docs]
            .some(d => (d.data().nome || '').toLocaleLowerCase('pt-BR') === nomeLower);
        if (duplicada) return res.status(400).json({ erro: 'Já existe uma categoria com esse nome' });

        const docRef = await db.collection('categorias').add({
            nome,
            cor,
            usuario_id: req.usuarioId,
            criado_em: new Date().toISOString()
        });
        res.status(201).json({ id: docRef.id, nome, cor, sistema: false });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao criar categoria' });
    }
});

app.delete('/categorias/:id', autenticarToken, async (req, res) => {
    try {
        const docRef = db.collection('categorias').doc(req.params.id);
        const doc = await docRef.get();

        if (!doc.exists) return res.status(404).json({ erro: 'Categoria não encontrada' });

        const data = doc.data();
        if (!data.usuario_id) {
            return res.status(403).json({ erro: 'Categoria de sistema não pode ser removida.' });
        }
        if (data.usuario_id !== req.usuarioId) {
            return res.status(403).json({ erro: 'Você não tem permissão para deletar esta categoria.' });
        }

        // Desvincula as tarefas que usavam essa categoria
        const tarefasSnap = await db.collection('tarefas')
            .where('usuario_id', '==', req.usuarioId)
            .where('categoria_id', '==', req.params.id)
            .get();
        const batch = db.batch();
        tarefasSnap.docs.forEach(t => batch.update(t.ref, { categoria_id: null }));
        batch.delete(docRef);
        await batch.commit();

        res.status(204).send();
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Falha ao deletar categoria' });
    }
});

/* --- TAREFAS --- */

app.get('/tarefas', autenticarToken, async (req, res) => {
    const status = req.query.status;
    try {
        let query = db.collection('tarefas').where('usuario_id', '==', req.usuarioId);
        if (status && STATUS.includes(status)) {
            query = query.where('status', '==', status);
        }

        const snapshot = await query.get();
        const tarefas = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Tarefas com prazo primeiro (mais próximo antes); sem prazo no fim; depois as mais recentes
        tarefas.sort((a, b) => {
            const pa = a.data_limite || null;
            const pb = b.data_limite || null;
            if (pa && !pb) return -1;
            if (!pa && pb) return 1;
            if (pa && pb && pa !== pb) return pa < pb ? -1 : 1;
            return (b.criado_em || '').localeCompare(a.criado_em || '');
        });

        res.status(200).json(tarefas);
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao buscar tarefas' });
    }
});

app.get('/estatisticas', autenticarToken, async (req, res) => {
    const hoje = dataLocal();
    const seteDias = new Date();
    seteDias.setDate(seteDias.getDate() - 6); // hoje + 6 dias anteriores
    const seteDiasAtras = dataLocal(seteDias);

    try {
        const snapshot = await db.collection('tarefas').where('usuario_id', '==', req.usuarioId).get();
        const tarefas = snapshot.docs.map(doc => doc.data());

        const total = tarefas.length;
        let concluidasHoje = 0, atrasadas = 0, concluidas7Dias = 0;
        for (const t of tarefas) {
            const concl = isoParaDataLocal(t.concluido_em);
            if (t.status === 'concluida' && concl) {
                if (concl === hoje) concluidasHoje++;
                if (concl >= seteDiasAtras) concluidas7Dias++;
            }
            const prazo = prazoData(t.data_limite);
            if (t.status === 'pendente' && prazo && prazo < hoje) atrasadas++;
        }

        res.status(200).json({ total, concluidasHoje, atrasadas, concluidas7Dias });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao calcular estatísticas' });
    }
});

app.get('/estatisticas/historico', autenticarToken, async (req, res) => {
    const period = req.query.period === 'monthly' ? 'monthly' : 'daily';

    try {
        const snapshot = await db.collection('tarefas').where('usuario_id', '==', req.usuarioId).get();
        const tarefas = snapshot.docs.map(doc => {
            const t = doc.data();
            return {
                criado: isoParaDataLocal(t.criado_em),
                concluido: t.status === 'concluida' ? isoParaDataLocal(t.concluido_em) : null,
                prazo: prazoData(t.data_limite)
            };
        });

        // Uma tarefa estava atrasada no dia D se: já existia, o prazo era antes de D
        // e ela ainda não tinha sido concluída até D.
        const atrasadaNoDia = (t, dia) =>
            t.prazo && t.prazo < dia && (!t.criado || t.criado <= dia) && (!t.concluido || t.concluido > dia);

        const result = [];
        const hojeStr = dataLocal();
        const [ano, mes, dia] = hojeStr.split('-').map(Number);

        if (period === 'monthly') {
            for (let i = 11; i >= 0; i--) {
                const ref = new Date(Date.UTC(ano, mes - 1 - i, 1));
                const chave = ref.toISOString().slice(0, 7); // AAAA-MM
                const fimMes = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
                const ultimoDia = fimMes < hojeStr ? fimMes : hojeStr;

                result.push({
                    data: chave,
                    registradas: tarefas.filter(t => t.criado && t.criado.startsWith(chave)).length,
                    concluidas: tarefas.filter(t => t.concluido && t.concluido.startsWith(chave)).length,
                    atrasadas: tarefas.filter(t => atrasadaNoDia(t, ultimoDia)).length
                });
            }
        } else {
            for (let i = 29; i >= 0; i--) {
                const diaISO = new Date(Date.UTC(ano, mes - 1, dia - i)).toISOString().slice(0, 10);
                result.push({
                    data: diaISO,
                    registradas: tarefas.filter(t => t.criado === diaISO).length,
                    concluidas: tarefas.filter(t => t.concluido === diaISO).length,
                    atrasadas: tarefas.filter(t => atrasadaNoDia(t, diaISO)).length
                });
            }
        }

        res.status(200).json(result);
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao gerar histórico' });
    }
});

app.post('/tarefas', autenticarToken, async (req, res) => {
    const { descricao, prioridade, categoria_id } = req.body;
    const titulo = typeof req.body.titulo === 'string' ? req.body.titulo.trim() : '';
    if (!titulo) return res.status(400).json({ erro: 'Título é obrigatório' });
    if (titulo.length > 200) return res.status(400).json({ erro: 'Título muito longo (máx. 200 caracteres)' });

    const data_limite = normalizarDataLimite(req.body.data_limite);
    if (data_limite === undefined) return res.status(400).json({ erro: 'Data limite inválida' });
    const tags = normalizarTags(req.body.tags);
    if (tags === null) return res.status(400).json({ erro: 'Tags devem ser uma lista de textos' });
    if (prioridade !== undefined && !PRIORIDADES.includes(prioridade)) return res.status(400).json({ erro: 'Prioridade inválida' });

    try {
        const catId = categoria_id || null;
        if (!(await categoriaPermitida(catId, req.usuarioId))) return res.status(400).json({ erro: 'Categoria inválida' });

        const novaTarefa = {
            usuario_id: req.usuarioId,
            titulo,
            descricao: typeof descricao === 'string' ? descricao.slice(0, 2000) : '',
            data_limite,
            prioridade: prioridade || 'media',
            categoria_id: catId,
            status: 'pendente',
            criado_em: new Date().toISOString(),
            tags: tags || []
        };

        const docRef = await db.collection('tarefas').add(novaTarefa);
        res.status(201).json({ id: docRef.id, ...novaTarefa });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao criar a tarefa' });
    }
});

app.put('/tarefas/:id', autenticarToken, async (req, res) => {
    const id = req.params.id;
    const { titulo, descricao, prioridade, status, categoria_id } = req.body;

    try {
        const tarefaRef = db.collection('tarefas').doc(id);
        const doc = await tarefaRef.get();

        if (!doc.exists || doc.data().usuario_id !== req.usuarioId) {
            return res.status(404).json({ erro: 'Tarefa não encontrada' });
        }
        const atual = doc.data();

        const updateData = {};
        if (titulo !== undefined) {
            const tt = typeof titulo === 'string' ? titulo.trim() : '';
            if (!tt || tt.length > 200) return res.status(400).json({ erro: 'Título inválido' });
            updateData.titulo = tt;
        }
        if (descricao !== undefined) updateData.descricao = typeof descricao === 'string' ? descricao.slice(0, 2000) : '';
        if (req.body.data_limite !== undefined) {
            const dl = normalizarDataLimite(req.body.data_limite);
            if (dl === undefined) return res.status(400).json({ erro: 'Data limite inválida' });
            updateData.data_limite = dl;
        }
        if (prioridade !== undefined) {
            if (!PRIORIDADES.includes(prioridade)) return res.status(400).json({ erro: 'Prioridade inválida' });
            updateData.prioridade = prioridade;
        }
        if (categoria_id !== undefined) {
            const catId = categoria_id || null;
            if (!(await categoriaPermitida(catId, req.usuarioId))) return res.status(400).json({ erro: 'Categoria inválida' });
            updateData.categoria_id = catId;
        }
        if (req.body.tags !== undefined) {
            const tags = normalizarTags(req.body.tags);
            if (tags === null) return res.status(400).json({ erro: 'Tags devem ser uma lista de textos' });
            updateData.tags = tags;
        }

        if (status !== undefined) {
            if (!STATUS.includes(status)) return res.status(400).json({ erro: 'Status inválido' });
            updateData.status = status;
            if (status === 'concluida') {
                // Mantém a data original se já estava concluída
                updateData.concluido_em = atual.status === 'concluida' && atual.concluido_em ? atual.concluido_em : new Date().toISOString();
            } else {
                updateData.concluido_em = null;
            }
        }

        if (Object.keys(updateData).length > 0) await tarefaRef.update(updateData);
        res.status(200).json({ id, ...atual, ...updateData });
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao atualizar a tarefa' });
    }
});

app.delete('/tarefas/:id', autenticarToken, async (req, res) => {
    try {
        const tarefaRef = db.collection('tarefas').doc(req.params.id);
        const doc = await tarefaRef.get();
        if (!doc.exists || doc.data().usuario_id !== req.usuarioId) {
            return res.status(404).json({ erro: 'Tarefa não encontrada' });
        }
        await tarefaRef.delete();
        res.status(204).send();
    } catch (error) {
        console.error(error);
        res.status(500).json({ erro: 'Erro ao deletar tarefa' });
    }
});

if (!process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`API Zen Grid rodando na porta ${PORT}`);
    });
}

module.exports = app;
