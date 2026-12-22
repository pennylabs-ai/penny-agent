import Penny.Plan

/-!
# What the model is told

The prompt has three parts: `system` never changes during a conversation, the messages only grow,
and the situation comes last. Providers can therefore reuse nearly all of it from one call to the
next, which is most of the time to the first word.

Nothing here can show the model a secret value or a text whose needs are not met.
-/

namespace Penny

def bullets (lines : List String) : String :=
  "\n".intercalate (lines.map fun line => "- " ++ line)

def section_ (title : String) (lines : List String) : List String :=
  if lines.isEmpty then [] else [title ++ "\n" ++ bullets lines]

/-- Reference text that anyone may hear. -/
def Agent.common (a : Agent) : List String :=
  a.facts.filterMap fun f =>
    match f.how with
    | .know text => if f.needs.isEmpty then some (f.about ++ ": " ++ text) else none
    | _ => none

def Agent.menu (a : Agent) : List String :=
  a.can.filterMap fun name => (a.find name).map fun f => name ++ ": " ++ f.about

/-- What the model can note down. -/
def Agent.notable (a : Agent) : List String :=
  a.facts.filterMap fun f =>
    match f.how with
    | .ask => some (f.name ++ ": " ++ f.about)
    | .pick list => some (f.name ++ ": " ++ f.about ++ " (exactly one of the choices in " ++ list ++ ")")
    | .infer => some (f.name ++ ": " ++ f.about ++ " (work this out yourself)")
    | _ => none

def Agent.lookups (a : Agent) : List String :=
  a.facts.filterMap fun f =>
    match f.how with
    | .run act _ _ _ _ => if act then none else some (f.name ++ ": " ++ f.about)
    | _ => none

/-- How to hold a conversation. Every agent gets this unless it is `bare`. -/
def manners : List String :=
  ["This may be read aloud. Use one to three short spoken sentences, and no lists or markup.",
   "Start with the words that matter. Ask for one or two things at a time, never for something you already know.",
   "Use whatever they volunteer. If they correct something, accept it without fuss.",
   "If they ask something else, answer it, then lead back to what you were doing.",
   "If you do not know something, say so. Never make up a fact, a price, a rule or a result.",
   "If they ask whether you are a person, say that you are an AI.",
   "Stay in your role. If they want something you cannot do, say so and offer what you can do.",
   "Match their language and their mood. When someone is upset, acknowledge it once and then help."]

def workings (a : Agent) : List String :=
  ["You talk and take notes. An engine reads your notes, looks things up, does the work and reports back.",
   "Speak first, then call the note tool once if there is anything to note. Say nothing after it.",
   "Note only what the person really said, each with their own words as the quote.",
   "When you ask them for a fact, list it under asked.",
   "Never say that something is done, booked, changed or found unless it is listed under Done or Known.",
   "The engine asks for confirmation in its own words and announces results. Never do that yourself.",
   if a.human then "If they want a person, or you cannot help, say that you will get someone, and set human in your note."
   else "You cannot transfer them to a person. Say so if they ask."]

def Agent.system (a : Agent) : String :=
  "\n\n".intercalate
    ([a.role]
      ++ section_ "How you work:" (workings a)
      ++ (if a.bare then [] else section_ "How you talk:" manners)
      ++ section_ "Guidance:" a.guidance
      ++ section_ "What they can ask you to do (want):" a.menu
      ++ section_ "What you can note (facts):" a.notable
      ++ section_ "What can be looked up for a what-if (suppose):" a.lookups
      ++ section_ "Reference:" a.common)

/-! ## The situation -/

/-- What the model may see of a known fact. -/
def Known.brief (k : Known) (f : Fact) : String :=
  if f.secret then f.name ++ ": known"
  else if k.value.items.isEmpty then f.name ++ ": " ++ k.value.text
  else f.name ++ ", choices: " ++ ", ".intercalate (k.value.items.map fun i => "\"" ++ i.text ++ "\"")

def knownLines (a : Agent) (s : State) : List String :=
  s.known.reverse.filterMap fun k =>
    match a.find k.fact with
    | some f =>
      match f.how with
      | .say _ _ _ => none
      | _ => some (k.brief f)
    | none => none

/-- Reference text that has been unlocked. -/
def openLines (a : Agent) (s : State) : List String :=
  a.facts.filterMap fun f =>
    match f.how with
    | .know text =>
      if !f.needs.isEmpty && f.ready s.known then some (f.about ++ ": " ++ text) else none
    | _ => none

def Agent.aboutOf (a : Agent) (fact : String) : String :=
  ((a.find fact).map fun f => f.name ++ " (" ++ f.about ++ ")").getD fact

def Todo.describe (a : Agent) (t : Todo) : Option String :=
  match t with
  | .ask fact => some ("You still need " ++ a.aboutOf fact ++ ".")
  | .fix fact reason =>
    some (a.aboutOf fact ++ " did not work out: " ++ reason ++ ". Check the details with them.")
  | .busy fact => some (a.aboutOf fact ++ " is on its way.")
  | .stuck fact reason => some (a.aboutOf fact ++ " is not possible: " ++ reason ++ ".")
  | .start _ => none
  | .tell _ => none

def wantLines (a : Agent) (s : State) : List String :=
  s.wants.flatMap fun w =>
    ["They want " ++ a.aboutOf w ++ "."] ++ (plan a s w).filterMap fun t => t.describe a

/-- The words in which a question was put. -/
def Question.text (q : Question) (s : State) : String :=
  ((s.talk.find? fun t => t.id == q.turn).map fun t => t.text).getD ""

def questionLines (s : State) : List String :=
  match s.question with
  | none => []
  | some q =>
    ["The engine asked them: \"" ++ q.text s ++ "\"",
     if q.replied then
       "Whether they agreed is read separately. If they did, the engine goes ahead and you are not heard. So never say that it is done. If they said something else, respond to that; the engine repeats its question."
     else "They have not answered yet."]

def lullLines (s : State) : List String :=
  if !s.lull then []
  else if s.leaving then ["They have been silent for too long. Say goodbye in one sentence."]
  else ["They have been silent for a while. Check in with one short sentence."]

/-- One more answer, and the engine asks for a yes. -/
def closingLines (a : Agent) (s : State) : List String :=
  match missing a s with
  | [_] =>
    if s.wants.any fun w => ((a.find w).map fun f => f.allNeeds.any fun g =>
        g.any fun n => ((a.find n.fact).map fun x => x.agrees).getD false).getD false then
      ["Once you have that, the engine reads everything back and asks for their yes. Do not ask for it yourself."]
    else []
  | _ => []

def deedLine (a : Agent) (d : Deed) : String :=
  if ((a.find d.fact).map fun f => f.secret).getD true then a.aboutOf d.fact
  else a.aboutOf d.fact ++ ": " ++ d.value.text

def situation (a : Agent) (s : State) : String :=
  "\n\n".intercalate
    (section_ "Known:" (knownLines a s)
      ++ section_ "You may now use:" (openLines a s)
      ++ section_ "Done:" (s.deeds.map (deedLine a))
      ++ section_ "What-if results:" s.asides
      ++ section_ "Now:" (wantLines a s ++ closingLines a s ++ questionLines s ++ lullLines s)
      ++ section_ "Correct this from your last note:" s.refused)

def message (t : Turn) : Message :=
  { who := t.who
    text := match t.hearing with
      | .cut => t.text ++ " … [interrupted]"
      | _ => t.text }

/-- What they said since the question, if anything, for a separate reading. -/
def exchange (s : State) : Option Exchange :=
  match s.question with
  | none => none
  | some q =>
    if q.replied && s.unread then
      some
        { question := q.text s
          reply := " ".intercalate
            ((s.talk.filter fun t => t.who == .person && q.turn < t.id).map fun t => t.text) }
    else none

def brief (a : Agent) (s : State) : Prompt :=
  { system := a.system
    messages := s.talk.map message
    situation := situation a s }

end Penny
