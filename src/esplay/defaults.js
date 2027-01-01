// EsPlay's starting settings, over Moonfin's. Each viewer can change them.
export const ESPLAY_DEFAULTS = {
  uiLanguage: 'es',
  displayFavoritesRows: true,
  displayCollectionsRows: true,
  displayGenresRows: true,
  showShuffleButton: false,
  showSyncPlayButton: false,
  showCalendarButton: false,
  mediaBarRowPeek: true,
  homeRowsMdblistRatingSources: ['stars', 'imdb', 'tmdb', 'tomatoes'],
  episodePreviewEnabled: true,
  mediaPreviewMode: 'trailer',
  previewVolume: 50,
  homeRowsPosterSize: 'large',
  homeRowsStyle: 'v2',
  modernCardTransitionSpeed: 'medium',
  detailScreenStyle: 'v2',
  showRatingBadges: true,
  navbarColor: 'black',
  updateNotificationsEnabled: false,
}

// The same for everyone, whatever is stored or synced: full quality, so the server never
// transcodes for a bitrate or resolution cap, and one media bar (featured.js picks its titles).
// Only reads see these. What is stored and synced stays as it was.
export const ESPLAY_FORCED = {
  maxBitrate: 200000000,
  maxVideoResolution: 'auto',
  preferTranscode: false,
  forceDirectPlay: false,
  featuredBarStyle: 'moonfin',
  featuredContentType: 'both',
  featuredItemCount: 5,
  featuredTrailerPreview: true,
  featuredTrailerMuted: false,
  autoAdvance: true,
  autoAdvanceInterval: 10,
  mediaBarSourceType: 'library',
  mediaBarLibraryIds: [],
  mediaBarCollectionIds: [],
  mediaBarExternalLists: [],
  excludedGenres: [],
  mediaBarMdblistEnabled: true,
  mediaBarMdblistRatingSources: ['imdb', 'tmdb', 'tomatoes'],
}

// EsPlay's starting Home: these rows in this order, the rest off.
const HOME_ROWS = ['collections', 'resume', 'livetv', 'onnow', 'favoriteSeries', 'favoriteMovies', 'latest-media', 'genres']

export const esplayHomeRows = (rows) =>
  rows
    .map((row) => {
      const at = HOME_ROWS.indexOf(row.id)
      return { ...row, enabled: at >= 0, order: at >= 0 ? at : HOME_ROWS.length + row.order }
    })
    .sort((a, b) => a.order - b.order)
