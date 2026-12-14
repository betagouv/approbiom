import { afterEach, describe, expect, it, vi } from 'vitest'
import { isRowPick } from './row-pick'

function row(html: string) {
    const scrolling = document.createElement('div')
    scrolling.tabIndex = 0
    scrolling.innerHTML = `<table><tbody><tr>${html}</tr></tbody></table>`
    document.body.append(scrolling)
    return scrolling.querySelector('tr')!
}

afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
})

describe('isRowPick', () => {
    it('picks on a click on the text of a row in a focusable scrolling area', () => {
        const tr = row('<td><span>Valbourg</span></td>')

        expect(
            isRowPick({ target: tr.querySelector('span'), currentTarget: tr })
        ).toBe(true)
    })

    it('leaves a click on a control of the row to it', () => {
        const tr = row('<td><button>Déplier</button></td>')

        expect(
            isRowPick({ target: tr.querySelector('button'), currentTarget: tr })
        ).toBe(false)
    })

    it('picks nothing when the click ends selecting text', () => {
        vi.spyOn(window, 'getSelection').mockReturnValue({
            toString: () => 'Valbourg',
        } as Selection)
        const tr = row('<td>Valbourg</td>')

        expect(isRowPick({ target: tr.cells[0], currentTarget: tr })).toBe(
            false
        )
    })
})
