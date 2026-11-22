export const guides = [
  {
    slug: "position-sizing",
    title: "How to size a position from a risk budget",
    summary: "Estimate a hypothetical position size from an entry price, a stop level, and the amount you can afford to lose.",
    sections: [
      {
        heading: "Work backward from the loss",
        text: "Suppose a hypothetical account has ₹50,000, and you set a ₹500 risk budget for one practice trade. A planned entry at ₹250 with a stop at ₹245 puts ₹5 per unit at risk before costs. If you reserve ₹50 for estimated total charges, divide the remaining ₹450 by ₹5 and round down. That gives 90 units, with an estimated ₹450 price loss plus ₹50 in charges.",
      },
      {
        heading: "Check the cash constraint",
        text: "At ₹250 per unit, 90 units require ₹22,500 before trading costs. If you allocate only ₹15,000 to the trade including the assumed ₹50 in charges, cap the size at 59 units. Apply both limits. If minimum trade size or other constraints make the order too large, skip the example.",
      },
      {
        heading: "Stress-test a worse exit",
        text: "A stop can trigger at ₹245 and still fill lower. At ₹243, a 90-unit position would lose ₹630 on price movement, or ₹680 including the assumed charges. Add a worse-fill scenario to the plan before comparing its risk budget against another idea.",
      },
    ],
  },
  {
    slug: "slippage-and-costs",
    title: "How slippage and charges change a paper result",
    summary: "Separate price movement, execution slippage, and fees in a worked paper-trade example.",
    sections: [
      {
        heading: "Start with the planned prices",
        text: "A hypothetical plan buys 40 units at ₹100 and sells at ₹108. The planned gross gain is 40 × ₹8, or ₹320. Write that down before the simulation so you can compare it with the prices you actually model.",
      },
      {
        heading: "Use the simulated fill prices",
        text: "Suppose the model buys at ₹101 and sells at ₹107. The simulated gross gain is now ₹240. The ₹80 difference from the plan comes from two ₹1-per-unit execution differences. If total charges are ₹36, the result after charges is ₹204. Once you calculate from fill prices, slippage is already included in that result.",
      },
      {
        heading: "Record your assumptions",
        text: "Log the assumed entry and exit fills, when the prices were observed, the quantity, and how you estimated fees. If an example lacks a bid or ask, record the missing input explicitly. For a second scenario, try a wider spread and compare how the result changes.",
      },
    ],
  },
  {
    slug: "paper-trade-journal",
    title: "How to review a paper trade in a journal",
    summary: "Use a repeatable review to compare your original plan with a simulated outcome.",
    sections: [
      {
        heading: "Write the plan before the outcome",
        text: "Record the entry condition, planned quantity, stop, target, and a time at which the setup expires. Include the reason you would skip the trade. Keeping this entry separate from your review helps preserve the decision you made with the information available at the time.",
      },
      {
        heading: "Track what happened",
        text: "Mark whether the setup triggered. If it did, record the simulated fills, exit reason, and estimated charges. For example, if you planned 30 units with a ₹4 price risk per unit, the planned price risk was ₹120. A ₹150 net loss is 1.25 times that planned price risk. Note that your comparison used pre-fee planned risk and a post-fee result.",
      },
      {
        heading: "Review a group of trades",
        text: "After several examples, count the setups you skipped, the entries you changed, and the exits that exceeded your planned loss. Review trades that followed the rules even when they lost money. Pick one recurring issue to test in the next group, such as consistently recording a worse-fill scenario.",
      },
    ],
  },
] as const;
