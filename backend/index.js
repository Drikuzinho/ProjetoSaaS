const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const knex = require('knex')(require('./knexfile').development); 

const app = express();
const port = 3001;
const JWT_SECRET = 'seu-segredo-super-secreto-para-nao-ser-descoberto-123'; 

app.use(cors());
app.use(express.json());

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token == null) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

const findNextNode = (currentNodeId, userReply, nodes, edges) => {
  const currentNode = nodes.find(n => n.id === currentNodeId);
  if (!currentNode) return null;

  // --- INÍCIO DA LÓGICA DA CONDIÇÃO ---
  if (currentNode.type === 'condition') {
    // Extrai a palavra-chave de dentro das aspas (ex: contém "preço")
    const match = currentNode.data.label.match(/"(.*?)"/);
    const keyword = match ? match[1] : '';

    // Verifica se a resposta do usuário (em minúsculas) inclui a palavra-chave (em minúsculas)
    const conditionResult = userReply.toLowerCase().includes(keyword.toLowerCase());
    
    // O sourceHandle será 'true' ou 'false'
    const handleId = conditionResult ? 'true' : 'false'; 

    const edge = edges.find(e => e.source === currentNodeId && e.sourceHandle === handleId);
    if (!edge) return null; // Não encontrou caminho para a condição
    return nodes.find(n => n.id === edge.target);
  }
  // --- FIM DA LÓGICA DA CONDIÇÃO ---

  if (currentNode.type === 'question' && currentNode.data.options) {
    const optionIndex = currentNode.data.options.findIndex(opt => opt === userReply);
    if (optionIndex === -1) return null; // Se a resposta não for uma das opções, não faz nada
    const handleId = `option-${optionIndex}`;
    const edge = edges.find(e => e.source === currentNodeId && e.sourceHandle === handleId);
    if (!edge) return null;
    return nodes.find(n => n.id === edge.target);
  } else {
    // Lógica padrão para blocos de mensagem ou outros que tenham uma única saída
    const edge = edges.find(e => e.source === currentNodeId);
    if (!edge) return null;
    return nodes.find(n => n.id === edge.target);
  }
};

const traverseFlow = (startNode, nodes, edges) => {
  let currentNode = startNode;
  const messagesToSend = [];
  while (currentNode) {
    messagesToSend.push(currentNode);
    if (currentNode.type === 'question' || currentNode.type === 'condition') { // Adicionado 'condition' para parar o fluxo
      break; 
    }
    const nextEdge = edges.find(e => e.source === currentNode.id);
    if (!nextEdge) {
      currentNode = null;
      break;
    }
    currentNode = nodes.find(n => n.id === nextEdge.target);
  }
  return messagesToSend;
};

// --- ROTAS DA API ---

app.post('/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) { return res.status(400).send('Email e senha são obrigatórios.'); }
  try {
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);
    await knex('users').insert({ email, password_hash });
    res.status(201).send('Usuário criado com sucesso no banco de dados!');
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT') { return res.status(409).send('Este email já está em uso.'); }
    res.status(500).send('Erro interno ao registrar usuário.');
  }
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) { return res.status(400).send('Email e senha são obrigatórios.'); }
  try {
    const user = await knex('users').where({ email }).first();
    if (!user) { return res.status(401).send('Email ou senha inválidos.'); }
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) { return res.status(401).send('Email ou senha inválidos.'); }
    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '1h' });
    res.status(200).json({ message: 'Login realizado com sucesso!', token, user: { id: user.id, email: user.email } });
  } catch (error) {
    res.status(500).send('Erro interno no servidor ao tentar fazer login.');
  }
});

app.get('/api/chatbots', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const chatbots = await knex('chatbots').where({ user_id: userId });
    res.json(chatbots);
  } catch (error) {
    res.status(500).send('Erro ao buscar os chatbots.');
  }
});

app.post('/api/chatbots', authenticateToken, async (req, res) => {
  try {
    const { name } = req.body;
    const userId = req.user.userId;
    if (!name || name.trim() === '') { return res.status(400).send('O nome do chatbot é obrigatório.'); }
    const [newChatbot] = await knex('chatbots').insert({ name, user_id: userId }).returning('*');
    res.status(201).json(newChatbot);
  } catch (error) {
    res.status(500).send('Erro ao criar o chatbot.');
  }
});

app.get('/api/chatbots/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const chatbot = await knex('chatbots').where({ id, user_id: userId }).first();
    if (!chatbot) { return res.status(404).send('Chatbot não encontrado ou não pertence a este usuário.'); }
    res.json(chatbot);
  } catch (error) {
    res.status(500).send('Erro ao buscar o chatbot.');
  }
});

app.put('/api/chatbots/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { nodes, edges } = req.body;
    const count = await knex('chatbots').where({ id, user_id: userId }).update({ nodes: JSON.stringify(nodes), edges: JSON.stringify(edges) });
    if (count === 0) { return res.status(404).send('Chatbot não encontrado ou não pertence a este usuário.'); }
    res.status(200).send('Chatbot salvo com sucesso!');
  } catch (error) {
    res.status(500).send('Erro ao salvar o chatbot.');
  }
});

app.delete('/api/chatbots/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const count = await knex('chatbots').where({ id, user_id: userId }).del();
    if (count === 0) { return res.status(404).send('Chatbot não encontrado ou não pertence a este usuário.'); }
    res.status(200).send('Chatbot excluído com sucesso!');
  } catch (error) {
    res.status(500).send('Erro ao excluir o chatbot.');
  }
});

// --- ROTAS DO MOTOR DE CHAT ---

app.post('/api/chat/start', authenticateToken, async (req, res) => {
  try {
    const { chatbotId } = req.body;
    const userId = req.user.userId;
    const chatbot = await knex('chatbots').where({ id: chatbotId, user_id: userId }).first();
    if (!chatbot) { return res.status(404).send('Chatbot não encontrado.'); }
    
    const nodes = JSON.parse(chatbot.nodes);
    const edges = JSON.parse(chatbot.edges);
    const startNode = nodes.find(node => node.type === 'start');
    if (!startNode) { return res.status(404).send('Nó de início não encontrado.'); }

    const firstNode = findNextNode(startNode.id, null, nodes, edges);
    if (!firstNode) { return res.json({ messages: [{ isEnd: true, text: "Este chatbot não tem um fluxo inicial." }] }); }

    const initialTurn = traverseFlow(firstNode, nodes, edges);
    res.json({ messages: initialTurn, currentNodeId: initialTurn[initialTurn.length - 1].id });
  } catch (error) {
    console.error('Erro ao iniciar o chat:', error);
    res.status(500).send('Erro ao iniciar o chat.');
  }
});

app.post('/api/chat/next', authenticateToken, async (req, res) => {
    try {
        const { chatbotId, currentNodeId, reply } = req.body;
        const userId = req.user.userId;
        const chatbot = await knex('chatbots').where({ id: chatbotId, user_id: userId }).first();
        if (!chatbot) { return res.status(404).send('Chatbot não encontrado.'); }

        const nodes = JSON.parse(chatbot.nodes);
        const edges = JSON.parse(chatbot.edges);
        
        let nextNode = findNextNode(currentNodeId, reply, nodes, edges);
        
        // Se a resposta a uma pergunta não for válida, talvez o usuário esteja tentando acionar uma condição.
        if (!nextNode && userReply) { 
            const conditionNode = nodes.find(n => n.type === 'condition'); // Lógica simplificada: encontra a primeira condição
            if(conditionNode) {
                nextNode = findNextNode(conditionNode.id, userReply, nodes, edges);
            }
        }

        if (!nextNode) { return res.json({ messages: [{ isEnd: true, text: "Obrigado por conversar!" }] }); }

        const nextTurn = traverseFlow(nextNode, nodes, edges);
        res.json({ messages: nextTurn, currentNodeId: nextTurn[nextTurn.length - 1].id });
    } catch (error) {
        console.error('Erro ao processar o próximo passo:', error);
        res.status(500).send('Erro ao processar o chat.');
    }
});

app.listen(port, () => {
  console.log(`O servidor está rodando em http://localhost:${port}`);
});