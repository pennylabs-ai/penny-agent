import Render.Extract
import Render.TypeScript

/-!
`lake exe render <language> <output file>` renders the agent core to another language.
-/

open Lean Render

def coreRoot : Name := `Penny

/-- The public entry points. Everything they use comes along. -/
def roots : List Name :=
  [`Penny.step, `Penny.Agent.problems, `Penny.missing, `Penny.pending]

unsafe def extractCore : IO Program := do
  initSearchPath (← findSysroot)
  enableInitializersExecution
  let env ← importModules #[{ module := coreRoot }] {} (loadExts := true)
  let ctx : Core.Context := { fileName := "<render>", fileMap := default, maxHeartbeats := 0 }
  let run : CoreM Program := (extract coreRoot roots).run'
  let (program, _) ← run.toIO ctx { env }
  return program

unsafe def main (args : List String) : IO UInt32 := do
  match args with
  | ["typescript", path] =>
    let header := "// Generated from core/Penny by `lake exe render`. Do not edit by hand."
    let program ← extractCore
    let clashes := TypeScript.clashes coreRoot program
    unless clashes.isEmpty do
      throw (IO.userError s!"these names clash in TypeScript: {clashes}")
    IO.FS.writeFile path (TypeScript.program coreRoot program header)
    return 0
  | _ =>
    IO.eprintln "usage: lake exe render typescript <output file>"
    return 1
