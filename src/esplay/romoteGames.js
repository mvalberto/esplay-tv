// Moonbase reads ROMs straight from disk and looks their art up in libretro,
// which misses names like "Ace of Aces (NA)". ROMote has already scraped
// those same files into Emby's own Game items, so EsPlay takes the box art
// and details from there, matching by file name and then by title.
import {api, getServerType, getServerUrl} from '../services/jellyfinApi.js';
import {getGame, getLibraries} from '../services/gamesApi.js';
import {getImageUrl} from '../utils/helpers.js';

const PAGE = 1000;

let pending = null;
let loaded = null;
let loadedFor = null;

const baseName = (path) => String(path || '').split(/[\\/]/).pop().toLowerCase();

// "Ace of Aces (NA)" and "Ace of Aces" are the same game for matching.
const titleKey = (title) => String(title || '')
	.toLowerCase()
	.replace(/\([^)]*\)|\[[^\]]*\]/g, '')
	.replace(/[^a-z0-9]+/g, ' ')
	.trim();

// ROMote opens each description with "🎮 To play, open the Play Game link on this
// page.", meant for Emby's web page, not for the app.
const withoutPlayHint = (overview) => String(overview || '').replace(/^\s*🎮[^\n]*\n*/, '');

const fetchIndex = async () => {
	const byFile = {};
	const byTitle = {};
	for (let start = 0; ; start += PAGE) {
		const result = await api.getItems({
			IncludeItemTypes: 'Game',
			Recursive: true,
			StartIndex: start,
			Limit: PAGE,
			Fields: 'Path,Overview,Genres,ProductionYear'
		});
		const items = result?.Items || [];
		items.forEach((item) => {
			const game = {
				id: item.Id,
				name: item.Name,
				imageTag: item.ImageTags?.Primary || null,
				overview: withoutPlayHint(item.Overview) || null,
				year: item.ProductionYear || null,
				genres: item.Genres || []
			};
			if (item.Path && !byFile[baseName(item.Path)]) byFile[baseName(item.Path)] = game;
			if (!byTitle[titleKey(item.Name)]) byTitle[titleKey(item.Name)] = game;
		});
		if (items.length < PAGE) break;
	}
	loaded = {byFile, byTitle};
	return loaded;
};

const load = () => {
	const server = getServerUrl();
	if (loadedFor !== server) {
		loadedFor = server;
		pending = null;
		loaded = null;
	}
	if (!pending) {
		const attempt = fetchIndex();
		pending = attempt;
		// A failed load is asked for again next time instead of being kept.
		attempt.catch(() => {
			if (pending === attempt) pending = null;
		});
	}
	return pending.catch(() => ({byFile: {}, byTitle: {}}));
};

const find = (index, game) =>
	index.byFile[baseName(game.fileName)] || index.byTitle[titleKey(game.title)] || null;

const WAIT_MS = 4000;
const art = {};

// The box art ROMote has for a game already read through withRomote, or null.
export const romoteArt = (gameId) => art[gameId] || null;

// Fills games in from ROMote: their box art, and the details Moonbase has none of. A slow server
// doesn't hold the games up for more than a few seconds.
export const withRomote = async (games) => {
	const list = (Array.isArray(games) ? games : [games]).filter(Boolean);
	if (!list.length || getServerType() !== 'emby') return games;
	const index = await Promise.race([load(), new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
	if (!index) return games;
	list.forEach((game) => {
		const match = find(index, game);
		if (!match) return;
		if (match.imageTag) art[game.id] = getImageUrl(getServerUrl(), match.id, 'Primary', {maxWidth: 400, tag: match.imageTag});
		game.overview = game.overview || match.overview;
		game.year = game.year || match.year;
		game.genre = game.genre || match.genres[0];
	});
	return games;
};

// The Moonbase game and library for an Emby Game item, or null when its ROM isn't
// in a Moonbase game library. Moonbase names a game by its ROM's path in base64url
// without padding, and the ROMote item points at that same file.
export const findMoonbaseGame = async (itemId) => {
	let gameId, libraries;
	try {
		const item = await api.getItem(itemId);
		if (!item?.Path) return null;
		gameId = btoa(unescape(encodeURIComponent(item.Path)))
			.replace(/\+/g, '-').replace(/\//g, '_').replace(/[=]+$/, '');
		libraries = await getLibraries();
	} catch (e) {
		return null;
	}
	for (const library of libraries || []) {
		try {
			// A ROM outside this library answers 404.
			const game = await getGame(library.id, gameId);
			if (game) return {library: {Id: library.id, Name: library.name}, game};
		} catch (e) {
			// Not in this library.
		}
	}
	return null;
};
