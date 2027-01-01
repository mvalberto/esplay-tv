// The channels the player zaps through when a channel was opened from a tag.
let lineup = []
export const setLineup = (channels) => {
  lineup = channels || []
}
export const lineupWith = (channelId) => (lineup.length > 1 && lineup.some((c) => c.Id === channelId) ? lineup : null)
