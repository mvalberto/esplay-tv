// EsPlay's media bar: the newest titles of the Películas and Series libraries, one of each in turn.
// The libraries go by name, in lower case.
const LIBRARIES = ['películas', 'series']

const itemsOf = (res) => (Array.isArray(res) ? res : (res && res.Items) || [])

export const newestFeatured = async (api, count, fields, isUsable) => {
  const views = itemsOf(await api.getLibraries().catch(() => null))
  const picked = views.filter((view) => LIBRARIES.indexOf(String(view.Name || '').trim().toLowerCase()) >= 0)
  const lists = await Promise.all(
    picked.map((view) =>
      api.getLatestItems({ ParentId: view.Id, IncludeItemTypes: view.CollectionType === 'tvshows' ? 'Series' : 'Movie', Limit: 40, Fields: fields })
        .then((res) => itemsOf(res).filter(isUsable))
        .catch(() => []),
    ),
  )
  const items = []
  for (let i = 0; items.length < count && lists.some((list) => i < list.length); i++) {
    lists.forEach((list) => i < list.length && items.length < count && items.push(list[i]))
  }
  return items
}
