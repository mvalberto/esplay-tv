// The page's color, or `color`, over a picture or a video, thinning out from the left or, with `up`, from the
// bottom. `stops` are [where, opacity in hex] along it. Plain quads with their ends colored, which
// cost an old TV less than a gradient shader.
import { For } from 'solid-js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'

export const SHADE_ART = [[0, 'ff'], [0.1, 'ff'], [0.28, 'a6'], [0.46, '40'], [0.62, '00']]
export const SHADE_BOTTOM = [[0, 'ff'], [0.06, 'ff'], [0.28, '80'], [0.55, '00']]

export default function Shade(props) {
  const bg = (alpha) => hex((props.color || theme().background).slice(0, 7) + alpha)
  return (
    <view x={props.x || 0} width={props.w} height={props.h} alpha={props.alpha === undefined ? 1 : props.alpha}>
      <For each={props.stops.slice(1)}>
        {([at, to], i) => {
          const [from, was] = props.stops[i()]
          return props.up ? (
            <view y={props.h * (1 - at)} width={props.w} height={props.h * (at - from)} colorTop={bg(to)} colorBottom={bg(was)} />
          ) : (
            <view x={props.w * from} width={props.w * (at - from)} height={props.h} colorLeft={bg(was)} colorRight={bg(to)} />
          )
        }}
      </For>
    </view>
  )
}
