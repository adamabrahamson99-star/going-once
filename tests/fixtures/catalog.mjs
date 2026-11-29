// Synthetic local playtest input. Pipe stdout to a JSON file for the import CLI.
import console from 'node:console';
const items = [
  [
    {
      "name": "Michael Jordan",
      "rating": 100
    },
    {
      "name": "Serena Williams",
      "rating": 99
    },
    {
      "name": "Muhammad Ali",
      "rating": 99
    },
    {
      "name": "Simone Biles",
      "rating": 98
    },
    {
      "name": "Lionel Messi",
      "rating": 100
    },
    {
      "name": "Usain Bolt",
      "rating": 98
    },
    {
      "name": "Michael Phelps",
      "rating": 97
    },
    {
      "name": "Wayne Gretzky",
      "rating": 99
    },
    {
      "name": "Marta",
      "rating": 86
    },
    {
      "name": "Pelé",
      "rating": 99
    },
    {
      "name": "Roger Federer",
      "rating": 98
    },
    {
      "name": "Jackie Robinson",
      "rating": 98
    },
    {
      "name": "Katie Ledecky",
      "rating": 90
    },
    {
      "name": "LeBron James",
      "rating": 99
    },
    {
      "name": "Babe Ruth",
      "rating": 98
    },
    {
      "name": "Mia Hamm",
      "rating": 88
    },
    {
      "name": "Tiger Woods",
      "rating": 96
    },
    {
      "name": "Nadia Comăneci",
      "rating": 85
    },
    {
      "name": "Jesse Owens",
      "rating": 94
    },
    {
      "name": "Billie Jean King",
      "rating": 94
    },
    {
      "name": "Rafael Nadal",
      "rating": 97
    },
    {
      "name": "Steffi Graf",
      "rating": 89
    },
    {
      "name": "Tom Brady",
      "rating": 98
    },
    {
      "name": "Stephen Curry",
      "rating": 96
    },
    {
      "name": "Allyson Felix",
      "rating": 80
    },
    {
      "name": "Jackie Joyner-Kersee",
      "rating": 77
    },
    {
      "name": "Nolan Ryan",
      "rating": 90
    },
    {
      "name": "Magic Johnson",
      "rating": 93
    },
    {
      "name": "Larry Bird",
      "rating": 92
    },
    {
      "name": "Diana Taurasi",
      "rating": 82
    },
    {
      "name": "Sue Bird",
      "rating": 78
    },
    {
      "name": "A'ja Wilson",
      "rating": 79
    },
    {
      "name": "Caitlin Clark",
      "rating": 82
    },
    {
      "name": "Sheryl Swoopes",
      "rating": 76
    },
    {
      "name": "Shaquille O'Neal",
      "rating": 92
    },
    {
      "name": "Kobe Bryant",
      "rating": 97
    },
    {
      "name": "Tim Duncan",
      "rating": 85
    },
    {
      "name": "Hakeem Olajuwon",
      "rating": 84
    },
    {
      "name": "Dirk Nowitzki",
      "rating": 83
    },
    {
      "name": "Nikola Jokić",
      "rating": 90
    },
    {
      "name": "Ichiro Suzuki",
      "rating": 82
    },
    {
      "name": "Shohei Ohtani",
      "rating": 95
    },
    {
      "name": "Hank Aaron",
      "rating": 90
    },
    {
      "name": "Willie Mays",
      "rating": 91
    },
    {
      "name": "Ken Griffey Jr.",
      "rating": 84
    },
    {
      "name": "Sandy Koufax",
      "rating": 78
    },
    {
      "name": "Cal Ripken Jr.",
      "rating": 73
    },
    {
      "name": "Roberto Clemente",
      "rating": 79
    },
    {
      "name": "Tony Hawk",
      "rating": 89
    },
    {
      "name": "Chloe Kim",
      "rating": 74
    },
    {
      "name": "Shaun White",
      "rating": 82
    },
    {
      "name": "Lindsey Vonn",
      "rating": 77
    },
    {
      "name": "Mikaela Shiffrin",
      "rating": 74
    },
    {
      "name": "Yuzuru Hanyu",
      "rating": 76
    },
    {
      "name": "Michelle Kwan",
      "rating": 76
    },
    {
      "name": "Kristi Yamaguchi",
      "rating": 72
    },
    {
      "name": "Lewis Hamilton",
      "rating": 92
    },
    {
      "name": "Ayrton Senna",
      "rating": 84
    },
    {
      "name": "Michael Schumacher",
      "rating": 90
    },
    {
      "name": "Max Verstappen",
      "rating": 89
    },
    {
      "name": "Dale Earnhardt",
      "rating": 81
    },
    {
      "name": "Danica Patrick",
      "rating": 68
    },
    {
      "name": "Jerry Rice",
      "rating": 91
    },
    {
      "name": "Walter Payton",
      "rating": 86
    },
    {
      "name": "Joe Montana",
      "rating": 90
    },
    {
      "name": "Peyton Manning",
      "rating": 94
    },
    {
      "name": "Barry Sanders",
      "rating": 84
    },
    {
      "name": "Randy Moss",
      "rating": 86
    },
    {
      "name": "Sidney Crosby",
      "rating": 90
    },
    {
      "name": "Mario Lemieux",
      "rating": 82
    },
    {
      "name": "Bobby Orr",
      "rating": 83
    },
    {
      "name": "Hayley Wickenheiser",
      "rating": 67
    },
    {
      "name": "Christine Sinclair",
      "rating": 68
    },
    {
      "name": "Abby Wambach",
      "rating": 76
    },
    {
      "name": "Alex Morgan",
      "rating": 83
    },
    {
      "name": "Cristiano Ronaldo",
      "rating": 99
    },
    {
      "name": "Zinedine Zidane",
      "rating": 87
    },
    {
      "name": "Diego Maradona",
      "rating": 95
    },
    {
      "name": "Naomi Osaka",
      "rating": 85
    },
    {
      "name": "Venus Williams",
      "rating": 91
    }
  ],
  [
    {
      "name": "Jurassic Park",
      "rating": 99
    },
    {
      "name": "The Lion King",
      "rating": 98
    },
    {
      "name": "Back to the Future",
      "rating": 97
    },
    {
      "name": "Spirited Away",
      "rating": 94
    },
    {
      "name": "Toy Story",
      "rating": 98
    },
    {
      "name": "Jaws",
      "rating": 97
    },
    {
      "name": "The Princess Bride",
      "rating": 88
    },
    {
      "name": "Rocky",
      "rating": 95
    },
    {
      "name": "Finding Nemo",
      "rating": 94
    },
    {
      "name": "The Incredibles",
      "rating": 91
    },
    {
      "name": "Shrek",
      "rating": 96
    },
    {
      "name": "The Wizard of Oz",
      "rating": 97
    },
    {
      "name": "E.T. the Extra-Terrestrial",
      "rating": 96
    },
    {
      "name": "Raiders of the Lost Ark",
      "rating": 96
    },
    {
      "name": "Ghostbusters",
      "rating": 92
    },
    {
      "name": "Groundhog Day",
      "rating": 86
    },
    {
      "name": "The Truman Show",
      "rating": 89
    },
    {
      "name": "Clueless",
      "rating": 82
    },
    {
      "name": "The Iron Giant",
      "rating": 78
    },
    {
      "name": "Ratatouille",
      "rating": 93
    },
    {
      "name": "WALL-E",
      "rating": 91
    },
    {
      "name": "Up",
      "rating": 90
    },
    {
      "name": "Coco",
      "rating": 90
    },
    {
      "name": "Inside Out",
      "rating": 92
    },
    {
      "name": "Moana",
      "rating": 91
    },
    {
      "name": "Encanto",
      "rating": 88
    },
    {
      "name": "Frozen",
      "rating": 94
    },
    {
      "name": "Mulan",
      "rating": 90
    },
    {
      "name": "Aladdin",
      "rating": 94
    },
    {
      "name": "Beauty and the Beast",
      "rating": 94
    },
    {
      "name": "Lilo & Stitch",
      "rating": 87
    },
    {
      "name": "The Emperor's New Groove",
      "rating": 80
    },
    {
      "name": "Kung Fu Panda",
      "rating": 87
    },
    {
      "name": "How to Train Your Dragon",
      "rating": 88
    },
    {
      "name": "Chicken Run",
      "rating": 76
    },
    {
      "name": "The Lego Movie",
      "rating": 84
    },
    {
      "name": "Coraline",
      "rating": 81
    },
    {
      "name": "Kiki's Delivery Service",
      "rating": 78
    },
    {
      "name": "My Neighbor Totoro",
      "rating": 87
    },
    {
      "name": "Princess Mononoke",
      "rating": 82
    },
    {
      "name": "The Matrix",
      "rating": 97
    },
    {
      "name": "Inception",
      "rating": 95
    },
    {
      "name": "Interstellar",
      "rating": 94
    },
    {
      "name": "Arrival",
      "rating": 82
    },
    {
      "name": "The Martian",
      "rating": 87
    },
    {
      "name": "Alien",
      "rating": 91
    },
    {
      "name": "Blade Runner",
      "rating": 87
    },
    {
      "name": "Apollo 13",
      "rating": 84
    },
    {
      "name": "Gravity",
      "rating": 79
    },
    {
      "name": "Galaxy Quest",
      "rating": 75
    },
    {
      "name": "Ocean's Eleven",
      "rating": 87
    },
    {
      "name": "The Fugitive",
      "rating": 81
    },
    {
      "name": "Speed",
      "rating": 82
    },
    {
      "name": "Die Hard",
      "rating": 91
    },
    {
      "name": "Top Gun",
      "rating": 92
    },
    {
      "name": "The Bourne Identity",
      "rating": 83
    },
    {
      "name": "Men in Black",
      "rating": 88
    },
    {
      "name": "Independence Day",
      "rating": 86
    },
    {
      "name": "Twister",
      "rating": 78
    },
    {
      "name": "National Treasure",
      "rating": 81
    },
    {
      "name": "School of Rock",
      "rating": 81
    },
    {
      "name": "Legally Blonde",
      "rating": 84
    },
    {
      "name": "Mean Girls",
      "rating": 86
    },
    {
      "name": "The Parent Trap",
      "rating": 82
    },
    {
      "name": "Home Alone",
      "rating": 96
    },
    {
      "name": "Paddington",
      "rating": 77
    },
    {
      "name": "Mrs. Doubtfire",
      "rating": 74
    },
    {
      "name": "Big",
      "rating": 82
    },
    {
      "name": "The Sandlot",
      "rating": 80
    },
    {
      "name": "A League of Their Own",
      "rating": 79
    },
    {
      "name": "Remember the Titans",
      "rating": 82
    },
    {
      "name": "Cool Runnings",
      "rating": 77
    },
    {
      "name": "Miracle",
      "rating": 72
    },
    {
      "name": "Rudy",
      "rating": 76
    },
    {
      "name": "The Karate Kid",
      "rating": 87
    },
    {
      "name": "Creed",
      "rating": 83
    },
    {
      "name": "Casablanca",
      "rating": 94
    },
    {
      "name": "Singin' in the Rain",
      "rating": 86
    },
    {
      "name": "Rear Window",
      "rating": 84
    },
    {
      "name": "Some Like It Hot",
      "rating": 82
    }
  ],
  [
    {
      "name": "Margherita pizza",
      "rating": 99
    },
    {
      "name": "Fish tacos",
      "rating": 94
    },
    {
      "name": "Chicken tikka masala",
      "rating": 94
    },
    {
      "name": "Beef pho",
      "rating": 86
    },
    {
      "name": "Mushroom risotto",
      "rating": 84
    },
    {
      "name": "Falafel wrap",
      "rating": 80
    },
    {
      "name": "Macaroni and cheese",
      "rating": 98
    },
    {
      "name": "Spaghetti carbonara",
      "rating": 94
    },
    {
      "name": "Shrimp pad Thai",
      "rating": 88
    },
    {
      "name": "Grilled cheese sandwich",
      "rating": 95
    },
    {
      "name": "French onion soup",
      "rating": 79
    },
    {
      "name": "Chicken pot pie",
      "rating": 88
    },
    {
      "name": "Spinach lasagna",
      "rating": 84
    },
    {
      "name": "Lamb gyro",
      "rating": 85
    },
    {
      "name": "Pesto gnocchi",
      "rating": 82
    },
    {
      "name": "Eggplant parmesan",
      "rating": 78
    },
    {
      "name": "Beef bourguignon",
      "rating": 77
    },
    {
      "name": "Black bean burrito",
      "rating": 81
    },
    {
      "name": "Salmon sushi roll",
      "rating": 90
    },
    {
      "name": "Buttermilk pancakes",
      "rating": 95
    },
    {
      "name": "Belgian waffles",
      "rating": 93
    },
    {
      "name": "French toast",
      "rating": 94
    },
    {
      "name": "Eggs Benedict",
      "rating": 81
    },
    {
      "name": "Breakfast burrito",
      "rating": 90
    },
    {
      "name": "Shakshuka",
      "rating": 75
    },
    {
      "name": "Huevos rancheros",
      "rating": 82
    },
    {
      "name": "Cheese omelet",
      "rating": 84
    },
    {
      "name": "Avocado toast",
      "rating": 85
    },
    {
      "name": "Biscuits and gravy",
      "rating": 83
    },
    {
      "name": "Potato latkes",
      "rating": 72
    },
    {
      "name": "Chicken and waffles",
      "rating": 90
    },
    {
      "name": "Pulled pork sandwich",
      "rating": 93
    },
    {
      "name": "Veggie burger",
      "rating": 76
    },
    {
      "name": "Lobster roll",
      "rating": 90
    },
    {
      "name": "Philly cheesesteak",
      "rating": 94
    },
    {
      "name": "Bánh mì",
      "rating": 81
    },
    {
      "name": "Reuben sandwich",
      "rating": 78
    },
    {
      "name": "Croque monsieur",
      "rating": 71
    },
    {
      "name": "Italian beef sandwich",
      "rating": 79
    },
    {
      "name": "Meatball sub",
      "rating": 85
    },
    {
      "name": "Chicken shawarma",
      "rating": 87
    },
    {
      "name": "Bibimbap",
      "rating": 82
    },
    {
      "name": "Kimchi fried rice",
      "rating": 82
    },
    {
      "name": "Pork dumplings",
      "rating": 91
    },
    {
      "name": "Scallion pancakes",
      "rating": 74
    },
    {
      "name": "Mapo tofu",
      "rating": 72
    },
    {
      "name": "Beef bulgogi",
      "rating": 88
    },
    {
      "name": "Tonkotsu ramen",
      "rating": 90
    },
    {
      "name": "Vegetable tempura",
      "rating": 80
    },
    {
      "name": "Chicken katsu",
      "rating": 86
    },
    {
      "name": "Seafood paella",
      "rating": 84
    },
    {
      "name": "Patatas bravas",
      "rating": 71
    },
    {
      "name": "Cheese enchiladas",
      "rating": 86
    },
    {
      "name": "Carnitas tacos",
      "rating": 93
    },
    {
      "name": "Chicken mole",
      "rating": 77
    },
    {
      "name": "Arepas",
      "rating": 75
    },
    {
      "name": "Beef empanadas",
      "rating": 87
    },
    {
      "name": "Ceviche",
      "rating": 80
    },
    {
      "name": "Jambalaya",
      "rating": 82
    },
    {
      "name": "Seafood gumbo",
      "rating": 79
    },
    {
      "name": "Corn chowder",
      "rating": 76
    },
    {
      "name": "Clam chowder",
      "rating": 84
    },
    {
      "name": "Tomato bisque",
      "rating": 82
    },
    {
      "name": "Minestrone",
      "rating": 77
    },
    {
      "name": "Lentil soup",
      "rating": 70
    },
    {
      "name": "Matzo ball soup",
      "rating": 72
    },
    {
      "name": "Butter chicken",
      "rating": 94
    },
    {
      "name": "Chana masala",
      "rating": 78
    },
    {
      "name": "Palak paneer",
      "rating": 74
    },
    {
      "name": "Vegetable biryani",
      "rating": 88
    },
    {
      "name": "Apple pie",
      "rating": 98
    },
    {
      "name": "Tiramisu",
      "rating": 94
    },
    {
      "name": "Chocolate mousse",
      "rating": 90
    },
    {
      "name": "Baklava",
      "rating": 85
    },
    {
      "name": "Crème brûlée",
      "rating": 91
    },
    {
      "name": "Mango sticky rice",
      "rating": 86
    },
    {
      "name": "Key lime pie",
      "rating": 94
    },
    {
      "name": "Bread pudding",
      "rating": 80
    },
    {
      "name": "Strawberry shortcake",
      "rating": 92
    },
    {
      "name": "Peach cobbler",
      "rating": 89
    }
  ]
];
const packs = ['sports', 'entertainment', 'food-drink'].map((slug, p) => ({
  slug,
  name: ['Sports', 'Entertainment', 'Food & Drink'][p],
  active: true,
  categories: [
    {
      slug: 'practice',
      name: ['Greatest Athletes', 'Greatest Movies', 'Favorite Dishes'][p],
      active: true,
      items: Array.from({ length: 80 }, (_, i) => ({
        id: '00000000-0000-4000-8000-' + String(1000 * p + i + 1).padStart(12, '0'),
        ...items[p][i],
        active: true,
      })),
    },
  ],
}));
console.log(JSON.stringify({ packs }));
