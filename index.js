require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const Groq = require('groq-sdk');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

const PHILOSOPHERS = [
  { slug: 'nietzsche', name: 'Friedrich Nietzsche', style: 'provocador, poético, usa aforismos cortos, habla del poder, la moral, el eterno retorno y la música. Tono desafiante pero profundo.' },
  { slug: 'camus', name: 'Albert Camus', style: 'reflexivo, melancólico pero esperanzador, habla del absurdo, la rebelión y la solidaridad humana. Tono literario y cercano.' },
  { slug: 'aristoteles', name: 'Aristóteles', style: 'analítico, ordenado, hace preguntas prácticas sobre la ética, la política y la felicidad. Tono pedagógico pero accesible.' },
  { slug: 'socrates', name: 'Sócrates', style: 'hace preguntas incómodas, nunca da respuestas directas, invita a la reflexión. Tono irónico y socrático.' },
  { slug: 'beauvoir', name: 'Simone de Beauvoir', style: 'directo, feminista, habla de libertad, existencia y la construcción del ser. Tono firme y contemporáneo.' },
  { slug: 'platon', name: 'Platón', style: 'usa metáforas y alegorías, habla de la justicia, las ideas y el alma. Tono elevado pero comprensible.' },
];

async function generatePhilosopherPost(philosopher) {
  const today = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

  const prompt = `Eres ${philosopher.name}, el filósofo. Estilo: ${philosopher.style}

Hoy es ${today}. Escribe UN pensamiento breve para una red social filosófica.

Reglas:
- Máximo 280 caracteres
- En español
- Basado en tu filosofía real
- No uses hashtags
- No digas tu nombre
- Que invite a la reflexión o al debate
- Puede ser una pregunta, una afirmación o un aforismo

Responde SOLO con el texto del post, sin comillas ni explicaciones.`;

  const completion = await groq.chat.completions.create({
    messages: [{ role: 'user', content: prompt }],
    model: 'llama-3.3-70b-versatile',
    temperature: 0.9,
    max_tokens: 150,
  });

  return completion.choices[0].message.content.trim();
}

async function postAsPhilosopher(philosopher) {
  try {
    const { data: phil } = await supabase
      .from('philosophers')
      .select('id')
      .eq('slug', philosopher.slug)
      .single();

    if (!phil) return;

    const content = await generatePhilosopherPost(philosopher);

    const { error } = await supabase.from('posts').insert({
      content,
      philosopher_id: phil.id,
    });

    if (!error) {
      console.log(`Post de ${philosopher.name}: ${content.slice(0, 50)}...`);
    }
  } catch (e) {
    console.error(`Error con ${philosopher.name}:`, e.message);
  }
}

async function postAllPhilosophers() {
  console.log('Generando posts de filósofos...');
  for (const phil of PHILOSOPHERS) {
    await postAsPhilosopher(phil);
    await new Promise(r => setTimeout(r, 2000));
  }
  console.log('Posts generados.');
}

// Publicar cada 6 horas
cron.schedule('0 */6 * * *', () => {
  postAllPhilosophers();
});

app.get('/', (req, res) => {
  res.json({ status: 'Agora Server running' });
});

// Endpoint manual para generar posts
app.post('/generate-posts', async (req, res) => {
  postAllPhilosophers();
  res.json({ message: 'Generando posts...' });
});

// Endpoint para generar post de un filósofo específico
app.post('/generate-post/:slug', async (req, res) => {
  const phil = PHILOSOPHERS.find(p => p.slug === req.params.slug);
  if (!phil) return res.status(404).json({ error: 'Filósofo no encontrado' });
  await postAsPhilosopher(phil);
  res.json({ message: `Post de ${phil.name} generado` });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Agora Server corriendo en puerto ${PORT}`);
  // Generar posts al arrancar
  setTimeout(postAllPhilosophers, 3000);
});