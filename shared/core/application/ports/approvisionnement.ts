import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Pays } from '@shared/core/domain/value-objects/pays'

export interface ApprovisionnementPort {
    list(): Promise<readonly Approvisionnement[]>

    create(
        approvisionnements: readonly Omit<Approvisionnement, 'id'>[]
    ): Promise<Approvisionnement['id'][]>

    update(
        id: Approvisionnement['id'],
        approvisionnement: Partial<Approvisionnement>
    ): Promise<void>

    delete(id: Approvisionnement['id']): Promise<void>

    listPaysDeProvenance(): Promise<readonly Pays[]>

    addPaysDeProvenance(pays: Pays): Promise<void>
}
