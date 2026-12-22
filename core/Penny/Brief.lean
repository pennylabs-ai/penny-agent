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

/-- Where the words of the model end and its note begins. What comes after it is never said. -/
def mark : String := "<penny-note>"

/-- A text that the model may read out. If the mark were in it, a faithful reader would end its answer
there, and what follows would pass for its note. -/
def unmarked (text : String) : String :=
  "(penny-note)".intercalate (text.splitOn mark)

/-- One item of a list. Its further lines are indented, so that nothing in it looks like a new part. -/
def item (text : String) : String :=
  "\n  ".intercalate ((unmarked text).splitOn "\n")

def section_ (title : String) (lines : List String) : List String :=
  if lines.isEmpty then [] else [title ++ "\n" ++ bullets (lines.map item)]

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
    | .run w => if w.act || f.secret then none else some (f.name ++ ": " ++ f.about)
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

/-- What a note can say, in JSON. A note is written behind the words, as text, and not handed in with
a tool: providers may shorten or hide what a model writes before it calls one. -/
def Agent.noting (a : Agent) : List String :=
  (if a.notable.isEmpty then [] else
    ["\"facts\": what they told you, picked or corrected in their last message. A list of {\"fact\": its name, \"value\": text, \"quote\": their own words for it, copied exactly, or \"\" if you worked it out yourself}."])
  ++ ["\"asked\": the names of the facts that you ask them for in this answer, also if you ask back about one that you know. A list."]
  ++ (if a.can.isEmpty then [] else
    ["\"want\": the names of what they ask for. A list. Leave out what is listed as what they want already, unless they ask for it again now: to have it first, tried again, or done once more.",
     "\"drop\": the names of what they no longer want. A list."])
  ++ (if a.notable.isEmpty || a.lookups.isEmpty then [] else
    ["\"suppose\": to compare, by looking something up with other values, without changing what is known. A list of {\"fact\": what to look up, \"given\": the other values, a list like that of facts}."])
  ++ ["\"wait\": true if they asked for a moment."]
  ++ (if a.human then ["\"human\": true if they want a person, or need one."] else [])
  ++ ["\"bye\": true if they are done and you have said goodbye."]

/-- How to write a note. This is the only place that shows the mark. -/
def writing : String :=
  "Speak first. Then, if there is anything to note, write " ++ mark ++ " and one JSON object, and nothing after it. Only what comes before " ++ mark ++ " is said to them. It looks like this:\nWhat you say. " ++ mark ++ "{\"asked\": [\"a name\"], \"wait\": true}"

def workings (a : Agent) : List String :=
  ["You talk and take notes. An engine reads your notes, looks things up, does the work and reports back.",
   "Note only what the person really said, each with their own words as the quote.",
   "When you ask them for a fact, or ask back about one, list it under asked.",
   "Never say that something is done, booked, changed or found unless it is listed under Done or Known.",
   "The engine asks for confirmation in its own words and announces results. Never do that yourself.",
   if a.human then "If they want a person, or you cannot help, say that you will get someone, and set human in your note."
   else "You cannot transfer them to a person. Say so if they ask."]

def Agent.system (a : Agent) : String :=
  "\n\n".intercalate
    ([a.role]
      ++ section_ "How you work:" (workings a)
      ++ [writing]
      ++ (if a.bare then [] else section_ "How you talk:" manners)
      ++ section_ "What a note can contain. Leave out what does not apply:" a.noting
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

/-- What has been done is listed by itself, and what has been told can be read above. -/
def Fact.listed (f : Fact) : Bool :=
  match f.how with
  | .say _ => false
  | .confirm _ _ => false
  | _ => !f.acts

def knownLines (a : Agent) (s : State) : List String :=
  s.known.reverse.filterMap fun k =>
    match a.find k.fact with
    | some f => if f.listed then (look s.known k.fact).map fun k => k.brief f else none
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
  | .outside fact =>
    some ("You still need " ++ a.aboutOf fact
      ++ ". You cannot note it: the application supplies it. If that takes something from them, ask them to do it.")
  | .fix fact reason =>
    some (a.aboutOf fact ++ " did not work out: " ++ reason ++ ". Check the details with them, or note want again if they ask to have it tried once more.")
  | .busy fact => if a.isConfirm fact then none else some (a.aboutOf fact ++ " is on its way.")
  | .stuck fact reason => some (a.aboutOf fact ++ " is not possible: " ++ reason ++ ".")
  | .start _ => none
  | .tell _ => none

def wantLines (a : Agent) (s : State) : List String :=
  s.wants.flatMap fun w =>
    ["They want " ++ a.aboutOf w ++ "."] ++ (plan a s w).filterMap fun t => t.describe a

/-- The words in which a question was put. -/
def questionLines (a : Agent) (s : State) : List String :=
  match s.question with
  | none => []
  | some q =>
    let last := ((a.find q.fact).map fun f => wornLine a f s).getD false
    let next := if last then
        "This was the third time, so the engine will not ask again by itself. If they still want it, note want, and it does."
      else "The engine repeats its question."
    ["The engine asked them: \"" ++ q.text ++ "\"",
     if !q.replied s then "They have not answered yet."
     else if a.wantsButton q.fact then
       "Only the button or key for it counts as a yes. If they agreed in words, ask them to use it. " ++ next
     else
       "Whether they agreed is read separately. If they did, the engine goes ahead and you are not heard. So never say that it is done. If they said something else, respond to that. " ++ next]

/-- What we have stopped asking about. -/
def shelvedLines (a : Agent) (s : State) : List String :=
  a.facts.filterMap fun f =>
    if !f.confirms then none
    else if refusedLine a f s then
      some ("They said no to: " ++ f.about ++ ". Leave it, and note want only if they ask for it after all, or give something else for it.")
    else if wornLine a f s then
      some ("They were asked three times and gave no clear answer: " ++ f.about
        ++ ". Leave it, and note want if they do want it, or give something else for it.")
    else none

/-- What it has asked back about, and they have not answered. -/
def recheckLines (s : State) : List String :=
  if s.unread || s.recheck.isEmpty then [] else
    ["You have asked them back about " ++ ", ".intercalate (s.recheck.map fun i => i.fact)
      ++ ", and they have not answered yet. As long as that is open, list it under asked again."]

/-- Why the model gets a turn although they have not said anything new. -/
def turnLines (s : State) : List String :=
  if s.lull then
    if s.leaving then ["They have been silent for too long. Say goodbye in one sentence."]
    else ["They have been silent for a while. Check in with one short sentence."]
  else
    match s.talk.getLast? with
    | none => []
    | some t =>
      if t.who == .person then []
      else if t.hearing == .cut then
        ["A noise interrupted you, and they have not said anything. Finish what you were saying."]
      else if s.unread then
        if (s.talk.reverse.takeWhile fun x => x.who == .agent).any fun x => x.own then
          ["Your answer broke off. Go on from there, without repeating what they have heard. Note what they told you, and list under asked what you have asked them."]
        else []
      else
        ["They have not said anything since you last spoke. Tell them what is new here, without repeating yourself. If you have already asked for what is missing, do not ask again, but list it under asked. If they told you something that is not noted yet, note it now. If there is nothing to add, say nothing."]

/-- One more answer, and the engine asks for a yes. -/
def closingLines (a : Agent) (s : State) : List String :=
  match missing a s with
  | [last] =>
    let next := (s.wants.find? fun w => !(plan a s w).any Todo.isStuck).bind fun w => a.find w
    let needs := (next.map fun f => f.needed).getD []
    if needs.contains last && needs.any a.isConfirm then
      ["Once you have that, the engine reads everything back and asks for their yes. Do not ask for it yourself."]
    else []
  | _ => []

def deedLine (a : Agent) (d : Deed) : String :=
  if a.isSecret d.fact then a.aboutOf d.fact else a.aboutOf d.fact ++ ": " ++ d.value.text

def situation (a : Agent) (s : State) : String :=
  "\n\n".intercalate
    (section_ "Known:" (knownLines a s)
      ++ section_ "You may now use:" (openLines a s)
      ++ section_ "Done:" (s.deeds.map (deedLine a))
      ++ section_ "What-if results:" ((s.asides.filter fun x => !x.told s).map fun x => x.text)
      ++ section_ "Now:"
          (wantLines a s ++ shelvedLines a s ++ closingLines a s ++ questionLines a s ++ recheckLines s ++ turnLines s)
      ++ section_ "Correct this from your last note:" s.refused
      -- Its earlier answers are shown without their notes, so it might think that there were none.
      ++ ["Write what you say. If there is anything to note, end with " ++ mark ++ " and the JSON."])

def message (hidden : List Nat) (t : Turn) : Message :=
  { who := t.who
    text := if hidden.contains t.id then "[left out]" else
      match t.hearing with
      | .cut => unmarked t.text ++ " … [interrupted]"
      | _ => unmarked t.text }

/-- The question that their latest words may answer, if they did not have to press a button. -/
def answered (a : Agent) (s : State) : Option Question :=
  s.question.bind fun q =>
    if q.replied s && s.unread && !a.wantsButton q.fact then some q else none

/-- The question and what they said since, for a separate reading. -/
def Question.exchange (q : Question) (s : State) : Exchange :=
  { question := q.text
    reply := " ".intercalate
      ((s.talk.filter fun t => t.answers q.turn).map fun t => t.text) }

def brief (a : Agent) (s : State) : Prompt :=
  { system := a.system
    messages := s.talk.map (message s.hidden)
    situation := situation a s }

end Penny
