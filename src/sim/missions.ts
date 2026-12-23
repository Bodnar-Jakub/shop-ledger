export interface ChainOption {
  label: string
  /** Added to the mission's difficulty. */
  risk: number
  /** Multiplies the reward. */
  reward: number
  items?: string[]
  contact?: boolean
  next?: string
  ending?: string
}
export interface ChainStep { title: string; text: string; options: ChainOption[] }
export interface Chain { id: string; name: string; steps: Record<string, ChainStep> }

export const CHAINS: Chain[] = [
  {
    id: 'well', name: 'The dry well', steps: {
      start: { title: 'The dry well', text: 'A village well went dry overnight. Something is scratching at the bottom.', options: [
        { label: 'Climb down at once', risk: 3, reward: 1.3, next: 'tunnel' },
        { label: 'Question the villagers first', risk: -2, reward: 0.8, next: 'miller' },
      ] },
      tunnel: { title: 'The tunnel below', text: 'The well opens into an old smugglers\' tunnel, and it is still in use.', options: [
        { label: 'Follow the smugglers', risk: 3, reward: 1.4, next: 'end' },
        { label: 'Block the tunnel and wait', risk: -2, reward: 0.9, next: 'end' },
      ] },
      miller: { title: 'The miller\'s secret', text: 'The miller has been selling the village water by the barrel.', options: [
        { label: 'Confront the miller', risk: 0, reward: 1.1, next: 'end' },
        { label: 'Offer the miller a deal', risk: -3, reward: 0.8, next: 'end' },
      ] },
      end: { title: 'Who owns the water', text: 'The village asks your champion to decide what happens to the spring.', options: [
        { label: 'Give it back to the village', risk: 0, reward: 1.2, contact: true, ending: 'The village now sells to you at a friend\'s price.' },
        { label: 'Claim the smugglers\' stash', risk: 4, reward: 2.2, items: ['silver_ring'], ending: 'The stash is yours, and nobody asks questions.' },
      ] },
    },
  },
  {
    id: 'lantern', name: 'The lantern road', steps: {
      start: { title: 'Lights on the marsh', text: 'Travelers follow lantern lights into the marsh and do not come back.', options: [
        { label: 'Follow the lights', risk: 4, reward: 1.4, next: 'house' },
        { label: 'Track the footprints', risk: 0, reward: 1, next: 'camp' },
      ] },
      house: { title: 'The house on stilts', text: 'An old woman keeps the lanterns. She says they keep something else away.', options: [
        { label: 'Believe her', risk: 0, reward: 1, next: 'end' },
        { label: 'Put out the lanterns', risk: 5, reward: 1.7, next: 'end' },
      ] },
      camp: { title: 'The wreckers\' camp', text: 'A gang has copied the lanterns to rob travelers.', options: [
        { label: 'Raid the camp', risk: 3, reward: 1.4, next: 'end' },
        { label: 'Free the prisoners quietly', risk: 1, reward: 1, next: 'end' },
      ] },
      end: { title: 'What walks the marsh', text: 'The thing in the marsh is real, and it is hungry.', options: [
        { label: 'Hunt it down', risk: 6, reward: 2.4, items: ['moonstone', 'moonstone'], ending: 'The marsh is quiet. The road is open again.' },
        { label: 'Rebuild the lantern road', risk: 0, reward: 1.2, contact: true, ending: 'Marsh traders now bring you their goods first.' },
      ] },
    },
  },
  {
    id: 'forge', name: 'The cold forge', steps: {
      start: { title: 'The cold forge', text: 'A famous smith vanished and left a half-finished blade behind.', options: [
        { label: 'Search the workshop', risk: 0, reward: 1, next: 'letters' },
        { label: 'Follow the cart tracks', risk: 3, reward: 1.3, next: 'fort' },
      ] },
      letters: { title: 'Letters in the ash', text: 'The smith owed money to people who do not send reminders.', options: [
        { label: 'Meet the lenders', risk: 3, reward: 1.4, next: 'end' },
        { label: 'Find the smith first', risk: 1, reward: 1.1, next: 'end' },
      ] },
      fort: { title: 'The border fort', text: 'The smith is alive, and forging weapons for a deserter captain.', options: [
        { label: 'Sneak the smith out', risk: 2, reward: 1.2, next: 'end' },
        { label: 'Challenge the captain', risk: 6, reward: 1.8, next: 'end' },
      ] },
      end: { title: 'The last blade', text: 'The smith offers to finish one last blade, or to work with you from now on.', options: [
        { label: 'Take the blade', risk: 2, reward: 1.2, items: ['runeblade'], ending: 'The blade hums when you hold it.' },
        { label: 'Take the partnership', risk: 0, reward: 1.3, contact: true, ending: 'The smith\'s old suppliers now know your name.' },
      ] },
    },
  },
  {
    id: 'heir', name: 'The false heir', steps: {
      start: { title: 'The false heir', text: 'Two people claim the same title. Both have asked for your champion.', options: [
        { label: 'Back the quiet one', risk: 1, reward: 1, next: 'archive' },
        { label: 'Back the loud one', risk: 3, reward: 1.4, next: 'duel' },
      ] },
      archive: { title: 'The sealed archive', text: 'The birth records are locked in the temple cellar.', options: [
        { label: 'Ask the temple for access', risk: -1, reward: 0.9, next: 'end' },
        { label: 'Break in at night', risk: 4, reward: 1.6, next: 'end' },
      ] },
      duel: { title: 'A duel at dawn', text: 'The rival heir has hired a champion too.', options: [
        { label: 'Fight the duel', risk: 5, reward: 1.7, next: 'end' },
        { label: 'Find out who paid for the rival', risk: 1, reward: 1.1, next: 'end' },
      ] },
      end: { title: 'The third claim', text: 'Neither is the heir. The real one is a baker who wants no part of it.', options: [
        { label: 'Keep the baker\'s secret', risk: 0, reward: 1.1, contact: true, ending: 'The grateful families open their trade houses to you.' },
        { label: 'Sell the truth', risk: 4, reward: 2.4, items: ['jade_mask'], ending: 'The truth was worth a great deal.' },
      ] },
    },
  },
  {
    id: 'bell', name: 'The sunken bell', steps: {
      start: { title: 'The sunken bell', text: 'A drowned town\'s bell rings before every storm. Sailors want it stopped, or found.', options: [
        { label: 'Dive for the bell', risk: 5, reward: 1.6, next: 'town' },
        { label: 'Chart the currents first', risk: 0, reward: 1, next: 'keeper' },
      ] },
      town: { title: 'The drowned town', text: 'The streets below are clean, as if someone still sweeps them.', options: [
        { label: 'Search the bell tower', risk: 3, reward: 1.4, next: 'end' },
        { label: 'Search the merchant quarter', risk: 5, reward: 1.9, next: 'end' },
      ] },
      keeper: { title: 'The lighthouse keeper', text: 'The keeper knows the pattern of the bell, and is afraid of it.', options: [
        { label: 'Learn the pattern', risk: 0, reward: 1, next: 'end' },
        { label: 'Take the keeper\'s boat', risk: 3, reward: 1.4, next: 'end' },
      ] },
      end: { title: 'The last toll', text: 'The bell can be raised, or left to warn the ships.', options: [
        { label: 'Raise the bell', risk: 6, reward: 2.2, items: ['star_chart', 'spyglass'], ending: 'It takes forty people to carry it ashore.' },
        { label: 'Leave it ringing', risk: 0, reward: 1.2, contact: true, ending: 'The captains remember who kept their warning.' },
      ] },
    },
  },
  {
    id: 'crown', name: 'The broken crown', steps: {
      start: { title: 'The broken crown', text: 'Pieces of an old crown are turning up in markets, and their owners are dying.', options: [
        { label: 'Buy a piece as bait', risk: 2, reward: 1.2, next: 'collector' },
        { label: 'Visit the old tomb', risk: 5, reward: 1.6, next: 'tomb' },
      ] },
      collector: { title: 'The collector', text: 'A collector offers to trade information for a favor.', options: [
        { label: 'Do the favor', risk: 1, reward: 1.1, next: 'end' },
        { label: 'Take the information', risk: 5, reward: 1.7, next: 'end' },
      ] },
      tomb: { title: 'The open tomb', text: 'The tomb was opened from the inside.', options: [
        { label: 'Seal it again', risk: 2, reward: 1.2, next: 'end' },
        { label: 'Go in', risk: 7, reward: 2.2, next: 'end' },
      ] },
      end: { title: 'The one who wore it', text: 'The old king wants his crown whole. He is willing to pay.', options: [
        { label: 'Return the pieces', risk: 2, reward: 1.6, contact: true, ending: 'The king sleeps, and his treasurers owe you.' },
        { label: 'Break it for good', risk: 7, reward: 2, items: ['crown_shard'], ending: 'One shard is left. It is worth a fortune.' },
      ] },
    },
  },
]

export const JOBS: [string, string][] = [
  ['Clear the old mine', 'Something has moved into the lower levels.'],
  ['Escort a spice merchant', 'The forest road is not safe this week.'],
  ['Recover a stolen ledger', 'The thieves took it to the river camps.'],
  ['Hunt the hill wolves', 'The shepherds have pooled their coin.'],
  ['Search the fallen tower', 'It belonged to a careless wizard.'],
  ['Carry medicine north', 'The pass is snowed in and the clock is running.'],
  ['Map the sea caves', 'The tide only allows a few hours a day.'],
  ['Break a bandit toll', 'They have been charging for a bridge they do not own.'],
  ['Find the lost surveyors', 'They stopped sending letters nine days ago.'],
  ['Guard the harvest fair', 'Last year ended in a brawl and a fire.'],
  ['Return a cursed idol', 'The owner insists it goes back by moonlight.'],
  ['Win the winter tournament', 'The prize table is better than usual.'],
]
