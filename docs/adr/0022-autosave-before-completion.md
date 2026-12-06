# ADR 0022 Verify autosave before the completion experience

Accepted for implementation 2026-12-06.

P05-001 stores and recovers accepted local game moves. It can exercise the verified P03-001 starter through tap selection, so it does not rely on hand preference, navigation or prototype accessibility. P03-003 explicitly requires that the final state is saved before celebration and can use the same durable commit path. Change P05-001 to depend on P03-001 and add P05-001 to P03-003. Keep P03-003's gesture prerequisite. P05-002 and P05-003 keep their existing prerequisites. The G3 device and accessibility gate and all acceptance criteria are unchanged.

Persist one versioned snapshot for the starter mode without touching identity, ranked results or sync. IndexedDB uses a strict read-write transaction and waits for completion. Native uses a prepared SQLite write with a monotonic revision, WAL and full synchronous durability. The shared controller ignores input until the stored board loads, acknowledges moves only after durable commit and restores the latest board after a conflicting write. Initial storage failure leaves the starter playable in memory with an on-screen notice. An unsuccessful durable write leaves the prior board and reports that the move did not save.
