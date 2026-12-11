'''
Notes to reader:
The extraction section takes the json from the dining hall websites and cuts out small unimportant bits to make the data readable in python
The parsing section turns the data into a (list of (list of dict)) where the outside list lists by location,
the inside list lists by menu item, and the dict contains all the descriptive & nutritional info for each menu item
Uploading is done by menu_database.py, which imports frank.py and frary.py (each calls scrape() here)

Issues that have not yet been fixed (but can be soon):
filter by servedate to only include the menu for the current day (this is easy)
filter out nutrient numbers smaller than 10^-3 to read 0 instead

Items that are filtered out:
Garlic knot and other items that have nutrients "NA|NA|NA|NA|NA..."
Salsa bars and other items that have >=1000 calories

Claude analysis on nutrient categories (mostly paraphrased):
The best-covered columns are calories, fat, saturated fat, cholesterol, sodium, carbs, fiber, sugars, protein, calcium and iron,
each with data for about 225 of 242 items (in frank_menu_items.json for oct9). Vitamin C and Vitamin A follow with about 195 each.
I believe that potassium and phosphorus should be dropped in the mapping because they are 0 when they shouldn't be 0, esp in protein high foods
(we have 18 nutrients to be mapped to 16 in each item)
Thus, Vitamin D will move over to column 16 in nutrients
Vitamin A is a bit shaky on column 15 because it doesn't match up with dairy/egg foods which should have high vitamin A,
but are high for orange and green vegetables as expected

Cut out all unnecessary macronutrients and added in allergens & dietary restrictions
Filtered items for today's menu
'''



import requests
import json
from functools import lru_cache

# print(os.getenv("DATABASE_URL"))

#extraction--------------------------------

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept": "application/json, text/javascript, */*;q=0.8",
}
# Shared helpers only: nothing is fetched on import. frank.py and frary.py each
# call scrape() on their own feed, so one broken feed doesn't take down the other.


@lru_cache(maxsize=None)   # one download per run, shared by today and tomorrow
def cleanJSON(url):
    '''makes the given json parsable by extracting the parts that matter
    abstracting for frank or frary'''
    for attempt in range(2):   # retry once on a timeout or dropped connection
        try:
            response = requests.get(url, headers=HEADERS, timeout=30)
            break
        except requests.RequestException:
            if attempt == 1:
                raise
    text = response.text
    start = text.find("{")
    end = text.rfind("}") #text is a jsonp file, json file is in between the {}

    if response.status_code != 200 or start == -1 or end == -1 or end < start:
        snippet = " ".join(text[:200].split())
        raise ValueError(f"No JSON object found (HTTP {response.status_code}): {snippet!r}")

    data = json.loads(text[start:end + 1])
    finalMenu = (data["EatecExchange"])["menu"]
    return finalMenu

#len(menu)=107 because the list menu has 107 elements as of 10/10/2026
#with each entry separated by location (they're separated for meals & day, but location is the lowest level)
#recipes: and recipe: are the same thing; they both separate by location

#parsing------------------------------------

NUTRIENT_LABELS = (
    "Calories (kcal)~CAL|Total Lipid/Fat (g)~TL|Saturated fatty acid (g)~FAS|"
    "Trans Fat (g)~TRF|Cholesterol (mg)~CHO|Sodium (mg)~Na|Carbohydrates (g)~CRB|"
    "Total Dietary Fiber (g)~FIB|Total Sugars (g)~SUG|Added Sugar (g)~SugA|"
    "Protein (g)~PRO|Vitamin C (mg)~vC|Calcium (mg)~CA|Iron (mg)~Fe|"
    "Vitamin A (mcg RAE)~(rae)|Vitamin D(iu)~VITD"
)
labels = [entry.split("~")[0] for entry in NUTRIENT_LABELS.split("|")]
excluded = ["Saturated", "Trans", "Added", "Vitamin", "Calcium", "Iron"]
excluded_indices = [i for i, s in enumerate(labels)
           if any(sub in s for sub in excluded)]
labels = [label for label in labels if not any(ex in label for ex in excluded)] #gets rid of the nutrients above

included_allergens = ["Peanut", "Tree nut" , "Milk" , "Egg" , "Soy", "Sesame",
                              "Fish", "Shellfish", "Wheat"]
included_dietary = ["Vegan", "Vegetarian", "Gluten Free"]



#the output style of this function can be changed into anything
#the structure is: (Dict description + nutrients))
def parseItem(recipeDict):
    '''recipeDict is one of the elements from the line "recipe" : {...}
    each dict is a specific menu item'''
    recipe = recipeDict
    info = {
        "itemID": recipe["@id"],
        "category": recipe["@category"],
        # "menuPosition": recipe["@menuPosition"],
        "description": recipe["@description"],
        "shortName": recipe["@shortName"],
        "serving": recipe["@servingDescription"],
    }
 
    if "@nutrients" in recipe:
        values = recipe["@nutrients"].split("|")
        assert len(values) == 16 #check if the list is consistently 16 for every item
        excluded = set(excluded_indices)
        values = [v for i, v in enumerate(values) if i not in excluded]
        assert len(values) == 16 - len(excluded_indices) #now check if the length updated
        if all(entry == "NA" for entry in values):
            print(recipe["@shortName"] + " has empty nutrients data")
            #this is a case where all entries are NA
            info.update({label: None for label in labels})
            #return info
        elif values[0] != "NA" and float(values[0]) >= 1000:
            print(recipe["@shortName"] + " has an abnormal amount of calories")
            #this is a case where calories are above 1000
            info.update({label: None for label in labels})
            #return info
        else:
            for i, label in enumerate(labels):
                if values[i] == "NA":
                    info[label] = None
                else:
                    info[label] = float(values[i])
            #return info

        #add dietary restrictions/allergens
        dietaryJSON = recipe["dietaryChoices"]["dietaryChoice"]
        dietaries = {
            dietary["@id"]: dietary.get("#text", "").strip().lower() == "yes"
            for dietary in dietaryJSON if dietary["@id"] in included_dietary
        }
        info.update(dietaries)

        allergensJSON = recipe.get("allergens", {}).get("allergen", [])
        if isinstance(allergensJSON, dict):      # xmltodict gives a dict, not a list, when there's only one
            allergensJSON = [allergensJSON]

        # what the recipe actually lists: {"Milk": True, "Tree nut - Almond": False, ...}
        present = {
            a["@id"]: a.get("#text", "").strip().lower() == "yes"
            for a in allergensJSON
        }

        # one key for EVERY allergen you care about, False if not listed
        allergens = {name: present.get(name, False) for name in included_allergens}

        # True if any tree-nut entry says yes
        allergens["Tree nut"] = any("Tree nut" in k and v for k, v in present.items())

        info.update(allergens)

    elif any(w.isupper() and sum(c.isalpha() for c in w) >= 2 for w in recipe["@shortName"].split()):
        print(recipe["@shortName"] + " has no nutrients data")
        info = None #the item is a thing like TODAY`S PIZZA, so we skip it

    else:
        info.update({label: None for label in labels})
        info.update({allergen: None for allergen in included_allergens})
        info.update({restriction: None for restriction in included_dietary})

    return info
 
    # info_nutrients = info
    # for i, label in enumerate(labels):
    #     if i < len(values) and values[i] != "NA":
    #         info_nutrients[label] = float(values[i])
    #     else:
    #         info_nutrients[label] = 0
 
    # return info_nutrients

#testing the first item in the json
#print(parseItem(testItem))

# testLocation0 = menu_frank[0]
# testLocation1 = menu_frank[1]
# testLocation2 = menu_frank[2]

#I will leave the parsers like this until we know which data types we want to return
#and if we decide on a database to store this data
#I will easily be able to iterate parseLocation over the ~100 locations across meals afterwards
def parseLocation(locationDict):
    '''Parses the menu items in one location of frank
    each element of the value of "menu": is a location
    list of the outputs of parseItem with id, servedate, meal appended onto every dict'''
    location = locationDict
    info = {
        # "locationID": location["@id"],
        "servedate": location["@servedate"],
        "dining_hall": (location["@location"].split())[0],
        "meal": location["@mealperiodname"]
    }

    if "closed" in location["recipes"]:
        #dining hall is closed that day, there is no "recipe" key instead there is a "closed" key
        return None
    elif "recipe" in location["recipes"]:
        itemsFile = location["recipes"]["recipe"]
    else:
        return None


    if isinstance(itemsFile, list):
        parsed = (parseItem(item) for item in itemsFile)
        returnItems = [{**p, **info} for p in parsed if p is not None]
        return returnItems
    elif isinstance(itemsFile, dict) and "@nutrients" in itemsFile:
        p = parseItem(itemsFile)
        if p is not None:
            return [{**p, **info}]
        return None
        #this is a complicated case
        #some location labels in frank will have only one item, thus itemsFile is just a dict of one item instead of a list of dicts with multiple items
        #however, some location labels will just be a dict and have 0 items, which is why we need to differentiate these two cases
    else:
        print("Skipped over " + itemsFile["@category"] + " in " + location["@mealperiodname"] + " on " + location["@servedate"] +
              " due to it being a category without any items")
        return None
        #in the case where there's a category with 0 items with nutritional info in them, commonly found in expo station

#testing the first location in the json
#print(parseLocation(testLocation0))
#print(parseLocation(testLocation1))
#print(parseLocation(testLocation2))


def entireMenu(entireMenu, day):
    '''parsed items for one day (a datetime.date); the feed lists about a week'''
    servedate = day.strftime("%Y%m%d")
    toReturn = []
    for location in entireMenu:
        if location.get("@servedate") != servedate:   # skip other days before parsing
            continue
        parsed = parseLocation(location)
        if parsed:
            toReturn += parsed
    return toReturn


def scrape(url, day):
    '''fetch one hall's feed (once per run) and return that day's parsed items'''
    return entireMenu(cleanJSON(url), day)

