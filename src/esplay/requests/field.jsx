import Keyboard from '../../ui/components/Keyboard.jsx'
import LoginField from '../../ui/components/account/LoginField.jsx'
import { usesNativeKeyboard } from '../../ui/components/account/nativeInput.js'

// One text field typed on the app's keyboard or the TV's own. `make` keeps its refs: open() starts
// typing and the page's focus() goes through holder(), which is the keyboard while it is up.
export const textField = ({ purpose, value, onText, onDone }) => {
  let field
  let keyboard
  let typing = false
  const close = (submitted, key) => {
    typing = false
    onDone(submitted, key)
  }
  const openNative = () => {
    const opened = field.openNative({ value: value(), password: false, onChange: onText, onClose: (submitted, key) => close(submitted, key) })
    if (!opened) close(false)
  }
  return {
    holder: () => (typing && !usesNativeKeyboard() ? keyboard : null),
    open() {
      typing = true
      if (usesNativeKeyboard()) return openNative()
      keyboard.open({ value: value(), purpose, password: false, recents: [] })
      keyboard.setFocus()
    },
    Field: (p) => <LoginField ref={(n) => (field = n)} x={p.x} y={p.y} w={p.w} value={value()} placeholder={p.placeholder} focused={p.focused} editing={p.editing} onPointerOver={p.onPointerOver} />,
    Board: () => <Keyboard ref={(n) => (keyboard = n)} overlay onKeyboardChange={onText} onKeyboardClose={(submitted) => close(submitted)} onKeyboardNative={openNative} />,
  }
}
