// EsPlay's servers hold genres in two languages, "Action" next to "Acción",
// because some items took their metadata in English. The genre screens show
// each genre once, under its Spanish name, with the titles of both.
const SPANISH_GENRES = {
	'action': 'Acción',
	'adventure': 'Aventura',
	'action & adventure': 'Acción y aventura',
	'animation': 'Animación',
	'anime': 'Anime',
	'biography': 'Biografía',
	'children': 'Infantil',
	'comedy': 'Comedia',
	'crime': 'Crimen',
	'documentary': 'Documental',
	'drama': 'Drama',
	'family': 'Familia',
	'fantasy': 'Fantasía',
	'film-noir': 'Cine negro',
	'food': 'Cocina',
	'game show': 'Concursos',
	'history': 'Historia',
	'home and garden': 'Hogar y jardín',
	'horror': 'Terror',
	'kids': 'Infantil',
	'mini-series': 'Miniserie',
	'music': 'Música',
	'musical': 'Musical',
	'mystery': 'Misterio',
	'news': 'Noticias',
	'reality': 'Reality',
	'romance': 'Romance',
	'science fiction': 'Ciencia ficción',
	'sci-fi': 'Ciencia ficción',
	'sci-fi & fantasy': 'Ciencia ficción y fantasía',
	'short': 'Cortometraje',
	'soap': 'Telenovela',
	'sport': 'Deporte',
	'sports': 'Deportes',
	'suspense': 'Suspense',
	'talk': 'Entrevistas',
	'talk show': 'Entrevistas',
	'thriller': 'Suspense',
	'travel': 'Viajes',
	'tv movie': 'Película de TV',
	'war': 'Bélica',
	'war & politics': 'Bélica y política',
	'western': 'Western'
};

// The Spanish name for a genre the providers wrote in English, else the name.
// A filter of several names ("Acción|Action") is named by its first one.
export const esplayGenreName = (name) => {
	const first = String(name || '').split('|')[0];
	return SPANISH_GENRES[first.trim().toLowerCase()] || first;
};

const keyOf = (name) => esplayGenreName(name)
	.toLowerCase()
	.replace(/[áà]/g, 'a')
	.replace(/[éè]/g, 'e')
	.replace(/[íì]/g, 'i')
	.replace(/[óò]/g, 'o')
	.replace(/[úùü]/g, 'u')
	.trim();

// The server's own names behind each Spanish one, as its genre lists are read.
const serverNames = {};

const remember = (name) => {
	const known = serverNames[keyOf(name)] = serverNames[keyOf(name)] || [];
	if (name && known.indexOf(name) < 0) known.push(name);
};

// What to ask the server for to get a genre's titles in both languages: every name it has for it
// joined with "|", which Emby reads as "any of".
export const serverGenres = (filter) => {
	if (!filter) return filter;
	const out = [];
	String(filter).split('|').forEach((name) => {
		const known = serverNames[keyOf(name)] || [];
		known.concat(name).forEach((n) => out.indexOf(n) < 0 && out.push(n));
	});
	return out.join('|');
};

// Folds genre items that share a Spanish name into one, named in Spanish. The first item's Id and
// artwork are kept.
export const mergeGenresBySpanishName = (genres) => {
	const merged = new Map();
	(genres || []).forEach((genre) => {
		const name = genre.Name || '';
		const key = keyOf(name);
		remember(name);
		const existing = merged.get(key);
		if (!existing) {
			merged.set(key, {...genre, Name: esplayGenreName(name)});
			return;
		}
		if (esplayGenreName(name) === name) existing.Name = name;
		Object.keys(genre).forEach((field) => {
			if (/Count$/.test(field) && typeof genre[field] === 'number') {
				existing[field] = (existing[field] || 0) + genre[field];
			}
		});
	});
	return Array.from(merged.values());
};

// An item's genres in Spanish, each once.
export const esplayGenres = (genres) => (genres || [])
	.map(esplayGenreName)
	.filter((name, index, all) => all.indexOf(name) === index);

// Puts the genres of every item in a server's answer in Spanish.
export const withSpanishGenres = (answer) => {
	const fix = (item) => {
		if (item && Array.isArray(item.Genres) && typeof item.Genres[0] === 'string') item.Genres = esplayGenres(item.Genres);
	};
	if (Array.isArray(answer)) answer.forEach(fix);
	else if (answer) {
		fix(answer);
		if (Array.isArray(answer.Items)) answer.Items.forEach(fix);
	}
	return answer;
};

// A genre list's answer with its two languages folded into one.
export const withMergedGenres = (answer) => {
	if (!answer || !Array.isArray(answer.Items)) return answer;
	const Items = mergeGenresBySpanishName(answer.Items);
	return {...answer, Items, TotalRecordCount: Items.length};
};
