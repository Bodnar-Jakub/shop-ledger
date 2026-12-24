import type { ClassId } from './classes'
import type { Personality } from './haggle'

/** Everything people say. Curly words are filled in: {x} a price, {item} and {extra} goods, {want} a kind of goods. */
type Lines = Record<Personality, string[]>

/** Said by customers over the counter. Every line that names a price must hold {x}. */
export const TALK = {
  open: {
    hurried: ["I'll give you {x} for it. Quickly, please.", '{x}, and I can be gone before the bell rings.', "No speeches. {x} for the {item}.", "My cart is blocking the lane. {x}?", "{x}. I have the coins in my hand already."],
    proud: ["{x}. A person of my standing does not beg.", 'I could have the {item} sent from the capital. But here I am. {x}.', "You may tell people I shop here. {x}.", "{x}, and I consider that generous.", "I have seen better. I have also seen worse. {x}."],
    thrifty: ["{x}. That is bread for a week, you know.", "I counted twice before I came in. {x} for the {item}.", "Let us not be hasty. {x}?", "My mother paid less. But {x}, since it is you.", "{x}. And I will feel it all winter."],
    friendly: ["Good to see a light in this window. Would {x} do?", "I'd like to take the {item} home. How about {x}?", "You keep a fine shop, for a haunted one. {x}?", "{x}? Tell me if that is rude, I never know.", "My neighbour says you are fair. So, {x}."],
  },
  /** For something made better than usual. */
  fine: {
    hurried: ["That is good work, even I can see it. {x}, now.", "Well made. {x}. Wrap it while we talk."],
    proud: ["At last, something worthy of me. {x}.", "Whoever made this has met a master. {x}."],
    thrifty: ["Fine work. It will outlast me. {x}, then.", "This one will not need replacing. {x}."],
    friendly: ["Oh, that is lovely work. {x}?", "Did you make this yourself? {x}, and well earned."],
  },
  /** Your price is not far off. */
  near: {
    hurried: ["{x}. Come on.", "Fine, {x}. Yes or no?", "The horses are getting cold. {x}.", "{x}, and we both get on with the day."],
    proud: ["I will allow {x}.", "{x}. Do not mistake manners for weakness.", "For the sake of the shop's good name, {x}.", "Let it be {x}, and let it be our secret."],
    thrifty: ["You are taking the lining of my purse. {x}.", "{x}. I shall skip supper.", "Let me count again. {x}.", "I found another coin in my boot. {x}."],
    friendly: ["Meet me in the middle? {x}.", "You drive a kind sort of bargain. {x}.", "Let's say {x}, and I'll ask after your roof.", "Ha! All right, {x}."],
  },
  /** Your price is far too high. */
  far: {
    hurried: ["I have no time for jokes. {x}.", "At that price I will walk, and fast. {x}.", "Did I hear that right? {x}."],
    proud: ["You must be joking. {x}.", "I asked for the {item}, not the building. {x}.", "Do I look like a tourist? {x}."],
    thrifty: ["I felt that in my chest. {x}.", "For that I could buy the tree and the smith. {x}.", "Say it slower, it may sound smaller. {x}."],
    friendly: ["Oh, you had me there for a moment. {x}.", "I like you, but not that much. {x}.", "My purse just fainted. {x}?"],
  },
  /** Nothing left after this. */
  last: {
    hurried: ["I am leaving. {x}, or nothing.", "One foot is out the door. {x}."],
    proud: ["My final word is {x}. I do not repeat myself.", "{x}. Consider the next answer carefully."],
    thrifty: ["{x} is all there is. Look, the purse is empty.", "Not one copper over {x}. Not one."],
    friendly: ["I would stay all day, but {x} is my last offer.", "{x}, and then I really must stop."],
  },
  quality: {
    hurried: ["I have eyes. Still {x}.", "Lovely. My cart does not care. {x}.", "You are spending my time, not my gold. {x}."],
    proud: ["A fair point. {x}, then.", "You do know your trade. {x}.", "Hm. I would not be seen with less. {x}."],
    thrifty: ["Shine does not fill a pot. {x}.", "Good is good, and {x} is {x}.", "Will it still look like that in spring? {x}."],
    friendly: ["I suppose so. {x}.", "Now that you show me, yes. {x}.", "You talk about it like an old friend. {x}."],
  },
  bundle: {
    hurried: ["{x} for the pair.", "I did not ask for that. {x} for both.", "Throw it in, then. {x}."],
    proud: ["I suppose the servants can use the {extra}. {x}.", "{x} for the pair. I came for the {item}.", "How practical. {x}."],
    thrifty: ["Now that is a bargain. {x} for both.", "Two for one trip? {x}, before you change your mind.", "The {extra} as well? {x}, gladly."],
    friendly: ["What a good idea. {x} for both.", "My sister will love the {extra}. {x}.", "You read my mind. {x} for the two."],
  },
  deal: {
    hurried: ["Done. Keep the string.", "Finally. Good day.", "Good. I was never here."],
    proud: ["You have done well today, shopkeeper.", "Acceptable. I may return.", "I shall mention your name. Quietly."],
    thrifty: ["There. Mind the coins, they are warm.", "A good price, I think. I will know by morning.", "Done. Do not tell them at home what is left."],
    friendly: ["Pleasure, as always.", "Done! You have made my day.", "I'll send my cousin along."],
  },
  /** They give up on you. */
  walk: {
    hurried: ["Too slow. Too dear. Goodbye.", "I could have walked to the next town by now."],
    proud: ["I have been insulted in better shops.", "You will hear about this. From important people."],
    thrifty: ["Then the purse stays shut.", "I will make do with the old one."],
    friendly: ["Ah well. Another day, perhaps.", "No hard feelings. A few, maybe."],
  },
  /** You turned them down. */
  refused: {
    hurried: ["You could have said so at once.", "Fine. Out of my way."],
    proud: ["You refuse me? How novel.", "Your loss, and I mean that."],
    thrifty: ["Good. Now I need not regret it.", "Saved again."],
    friendly: ["Fair enough. Take care in here.", "All right. It was nice to talk."],
  },
} satisfies Record<string, Lines>
export type Moment = keyof typeof TALK

/** What you say, so that the talk reads like one. */
export const YOURS = {
  counter: ["{x}, and it is yours.", "I was thinking of {x}.", "{x}. I have a debt to feed.", "Make it {x}.", "It cost me sleep. {x}."],
  quality: ["Feel the weight of it. That is proper work.", "Look closer. You will not find a flaw.", "This will still be here when we are both gone."],
  bundle: ["And I will add the {extra}.", "Take the {extra} with it.", "Since you came all this way, the {extra} too."],
}

/** Said around the shop, over people's heads. */
export const CHATTER = {
  first: ["So this is the place.", "I heard someone had opened this up again.", "Darker than I expected.", "Is it always this quiet in here?", "Something moved under the floor."],
  back: ["Me again.", "Back for more.", "What is new today?", "Still standing, I see."],
  friend: ["My favourite shop, and I mean it.", "There you are! Good to see you.", "I told my whole street about you.", "I walked past two other shops to get here."],
  grudge: ["Let us see if you are quicker today.", "I have not forgotten last time.", "One more chance. One.", "I am only here because it is raining."],
  none: ["No {want} at all?", "I came for {want}. Ah well.", "An empty shelf tells no tales.", "Do you know who does sell {want}?"],
  dear: ["{x} for the {item}? No.", "{x}? I only wanted to buy one.", "At {x} I will wait for a sale.", "{x}! I shall just look, then."],
  /** Dearer than down the street. {x} is what they ask there. */
  cheaper: ["The Crooked Coin asks {x} for that.", "{x}, down the street. I saw it this morning.", "Silas would give it to me for {x}.", "I can get the {item} for {x} next door."],
  /** Back from the other shop. */
  returned: ["I tried the Crooked Coin. Never again.", "Silas counts change like he hates it. I am back.", "Did you miss me? I was only next door.", "Their bread was mostly air."],
  swap: ["Too much for me. The {item} will do.", "I will take the {item} instead.", "The {item} is kinder to my purse."],
  crowded: ["That line is longer than my patience.", "I will come back when it is quiet.", "All those people? No."],
  waiting: ["Excuse me? Anyone?", "I have been standing here a while.", "Hello? Shopkeeper?", "My feet are growing roots."],
  tired: ["That is it. I am leaving.", "I will spend my gold where someone wants it.", "Nobody serves here. Nobody!", "Ridiculous."],
  thanks: ["Thank you kindly.", "Just what I needed.", "Good day to you.", "That will do nicely.", "Fair price, that."],
  helped: ["Your clerk has very cold hands.", "Polite little thing, that one.", "It counted my change twice. Good.", "Where do you find such staff?"],
}
export type Chat = keyof typeof CHATTER

/** The rival over his counter. {x} is how many townspeople shop there. */
export const SILAS = {
  plain: ["Ah, the neighbour. Come to see how it is done?", "Look all you like. Looking is free.", "I hear you serve customers in the dark. How quaint.", "Do keep your prices up. I enjoy it."],
  sale: ["Everything must go. Mostly {want}.", "Cheap {want} today! Tell your customers. I already have."],
  winning: ["{x} of your regulars, and counting.", "Your friends say hello. They are all in here."],
  broke: ["You would not have a coin to spare?", "Make me an offer. Please.", "Business is... resting."],
  goblin: ["Boss! Look! I sold a thing!", "Crooked man gone. Straight prices now.", "Boss, the till bites. Good till."],
}
/** The stallkeepers. {x} is their price for one. */
export const HAWK = {
  fresh: ["{item}, only {x} each! Today only!", "You there! {x} for {item}. Do not ask where from.", "Fell off a cart, this {item}. {x} and it is yours."],
  sold: ["All gone. Tomorrow, maybe.", "You cleaned me out. Come back tomorrow."],
}

/** Said by those who walk past your shop or stand about outside it. */
export const STREET_TALK = {
  passing: ["Evening, neighbour.", "Is that shop lit all night?", "Mind the puddles. They are deeper than they look.", "Late again. My supper will be cold.", "I saw a light under your floor last night.", "Good night to be indoors.", "My cousin swears by your bread.", "That cat has walked along with me since the bridge.", "Something howled up by the pines.", "The tax man lives on this street, you know."],
  fire: ["Best fire on the street. Only fire on the street.", "I shall go in and buy something. In a minute.", "He knows four songs. This is the sad one.", "The dog is not mine. I thought it was yours.", "They say the old owner never left."],
  lute: ["Any requests? Not that one.", "This next one is about debt.", "A song for the shopkeeper!", "I used to play for a duke. Briefly."],
}

/** What people say about the news while it lasts. */
export const GOSSIP: Record<string, string[]> = {
  bandits: ["They took the miller's boots. While he was in them.", "I do not go out without a blade now."],
  garrison: ["My son signed up. He needs a helmet, and sense.", "The sergeant sent me. Anything that stops an arrow."],
  fever: ["Do not stand too close. *cough*", "The whole lane is coughing.", "Is there anything left for the fever?"],
  famine: ["Bread, cheese, anything. The barns are bare.", "We had turnip again. Only turnip."],
  bridge: ["Two days around, with the bridge out!", "Half the bridge is in the river."],
  collector: ["The collector paid Osric forty for a cup.", "Anything old and strange? The collector is buying."],
  armory: ["Every farmer has a militia spear now.", "The armory is nearly empty."],
  smiths: ["My smith is using breastplates as pans.", "Armor is cheap as nails this week."],
  guild: ["The alchemists are pouring it out by the bucket."],
  harvest: ["If I see one more cabbage...", "Our cellar will not close for all the food."],
  convoy: ["Forty wagons! I counted.", "The convoy sells planks like bread."],
  estate: ["The old lord's spoons went for nothing.", "They sold his portrait to a tavern."],
  fair: ["Have you seen the dancing bear?", "I ate something on a stick. I want another."],
  payday: ["Payday! Show me the good shelf.", "The mine finally paid. Quick, before I am sensible."],
  rain: ["It is black. The rain is black.", "I am only here to dry off."],
}

/** The right kind of goods, but made for someone else. */
export const UNFIT = ["Fine {want}, but not for the likes of me.", "I could not even lift that. Nothing simpler?", "Those {want} are made for someone else.", "Handsome. No use to me, though."]
/** What gives someone's trade away. */
export const TRADE_TALK: Record<ClassId, string[]> = {
  townsfolk: ["Something for supper, I think.", "The children eat like wolves.", "Just a few things for the house."],
  fighter: ["My last sword stayed in a troll.", "Steel. Show me steel.", "This dent? You should see the other one.", "Anything that keeps my insides inside."],
  ranger: ["Three weeks in the pines. I need supplies.", "The wolves are closer this year.", "I travel light. Mostly.", "Do you have string? I always need string."],
  mage: ["Do not mind the smoke. It follows me.", "The stars said you would be open.", "I need it before the moon turns.", "Whatever is in your cellar, it waved."],
  artisan: ["I can make it better, but I need the parts.", "Who planed this shelf? Shameful.", "The forge is hot and the bins are empty."],
  noble: ["Is this all there is? Truly?", "My carriage will wait. It always does.", "Something nobody else has, please.", "Do not bow. Well, a little."],
  rogue: ["I was never here.", "Nice lock on that door. Was.", "Is that window always open?", "I pay in small coins. Do not ask."],
}

/** Which line it is comes from `key` alone, so talking never touches the dice. */
export function fill(list: string[], key: number, words: { x?: number; item?: string; extra?: string; want?: string } = {}): string {
  return list[key % list.length].replace(/\{(\w+)\}/g, (_, k) => { const v = words[k as keyof typeof words]; return typeof v === 'number' ? v.toLocaleString('en-US') : v ?? '' })
}
