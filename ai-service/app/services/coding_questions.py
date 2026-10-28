"""Coding interview question bank with test cases for 5 languages.

Each question includes a description, starter code per language, and test cases
with expected outputs.
"""

CODING_QUESTIONS = [
    {
        "id": "two_sum",
        "title": "Two Sum",
        "description": "Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`. Return the result as a list of two indices.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def two_sum(nums, target):\n    pass\n",
            "javascript": "function twoSum(nums, target) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // your code here\n        return new int[]{};\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        // your code here\n        return {};\n    }\n};\n",
            "go": "func twoSum(nums []int, target int) []int {\n    // your code here\n    return nil\n}\n",
        },
        "testCases": [
            {"input": "[2,7,11,15], 9", "expected": "[0, 1]"},
            {"input": "[3,2,4], 6", "expected": "[1, 2]"},
            {"input": "[3,3], 6", "expected": "[0, 1]"},
        ],
        "category": "Arrays & Hashing",
    },
    {
        "id": "reverse_string",
        "title": "Reverse String",
        "description": "Write a function that reverses a string. The input string is given as an array of characters. You must reverse it in-place.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def reverse_string(s):\n    pass\n",
            "javascript": "function reverseString(s) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public void reverseString(char[] s) {\n        // your code here\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    void reverseString(vector<char>& s) {\n        // your code here\n    }\n};\n",
            "go": "func reverseString(s []byte) {\n    // your code here\n}\n",
        },
        "testCases": [
            {"input": "['h','e','l','l','o']", "expected": "['o','l','l','e','h']"},
            {"input": "['H','a','n','n','a','h']", "expected": "['h','a','n','n','a','H']"},
        ],
        "category": "Strings",
    },
    {
        "id": "is_palindrome",
        "title": "Valid Palindrome",
        "description": "Given a string `s`, return `true` if it is a palindrome considering only alphanumeric characters and ignoring cases.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def is_palindrome(s):\n    pass\n",
            "javascript": "function isPalindrome(s) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public boolean isPalindrome(String s) {\n        // your code here\n        return false;\n    }\n}\n",
            "cpp": "#include <string>\nusing namespace std;\nclass Solution {\npublic:\n    bool isPalindrome(string s) {\n        // your code here\n        return false;\n    }\n};\n",
            "go": "func isPalindrome(s string) bool {\n    // your code here\n    return false\n}\n",
        },
        "testCases": [
            {"input": "'A man, a plan, a canal: Panama'", "expected": "true"},
            {"input": "'race a car'", "expected": "false"},
            {"input": "' '", "expected": "true"},
        ],
        "category": "Strings",
    },
    {
        "id": "max_subarray",
        "title": "Maximum Subarray",
        "description": "Given an integer array `nums`, find the contiguous subarray (containing at least one number) which has the largest sum and return its sum.",
        "difficulty": "medium",
        "starterCode": {
            "python": "def max_subarray(nums):\n    pass\n",
            "javascript": "function maxSubArray(nums) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int maxSubArray(int[] nums) {\n        // your code here\n        return 0;\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    int maxSubArray(vector<int>& nums) {\n        // your code here\n        return 0;\n    }\n};\n",
            "go": "func maxSubArray(nums []int) int {\n    // your code here\n    return 0\n}\n",
        },
        "testCases": [
            {"input": "[-2,1,-3,4,-1,2,1,-5,4]", "expected": "6"},
            {"input": "[1]", "expected": "1"},
            {"input": "[5,4,-1,7,8]", "expected": "23"},
        ],
        "category": "Dynamic Programming",
    },
    {
        "id": "linked_list_cycle",
        "title": "Linked List Cycle",
        "description": "Given `head`, the head of a linked list, determine if the linked list has a cycle in it. Return `true` if there is a cycle, `false` otherwise. Use Floyd's cycle detection algorithm.",
        "difficulty": "medium",
        "starterCode": {
            "python": "def has_cycle(head):\n    pass\n",
            "javascript": "function hasCycle(head) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public boolean hasCycle(ListNode head) {\n        // your code here\n        return false;\n    }\n}\n",
            "cpp": "class Solution {\npublic:\n    bool hasCycle(ListNode *head) {\n        // your code here\n        return false;\n    }\n};\n",
            "go": "func hasCycle(head *ListNode) bool {\n    // your code here\n    return false\n}\n",
        },
        "testCases": [
            {"input": "[3,2,0,-4], pos=1", "expected": "true"},
            {"input": "[1,2], pos=-1", "expected": "false"},
        ],
        "category": "Linked Lists",
    },
    {
        "id": "fibonacci",
        "title": "Fibonacci Number",
        "description": "Write a function that returns the nth Fibonacci number. F(0) = 0, F(1) = 1, F(n) = F(n-1) + F(n-2) for n > 1.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def fibonacci(n):\n    pass\n",
            "javascript": "function fibonacci(n) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int fibonacci(int n) {\n        // your code here\n        return 0;\n    }\n}\n",
            "cpp": "class Solution {\npublic:\n    int fibonacci(int n) {\n        // your code here\n        return 0;\n    }\n};\n",
            "go": "func fibonacci(n int) int {\n    // your code here\n    return 0\n}\n",
        },
        "testCases": [
            {"input": "2", "expected": "1"},
            {"input": "5", "expected": "5"},
            {"input": "10", "expected": "55"},
        ],
        "category": "Dynamic Programming",
    },
    {
        "id": "binary_search",
        "title": "Binary Search",
        "description": "Given a sorted array of distinct integers and a target value, return the index if the target is found. If not, return -1. You must write an algorithm with O(log n) runtime complexity.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def binary_search(nums, target):\n    pass\n",
            "javascript": "function binarySearch(nums, target) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int search(int[] nums, int target) {\n        // your code here\n        return -1;\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    int search(vector<int>& nums, int target) {\n        // your code here\n        return -1;\n    }\n};\n",
            "go": "func search(nums []int, target int) int {\n    // your code here\n    return -1\n}\n",
        },
        "testCases": [
            {"input": "[-1,0,3,5,9,12], 9", "expected": "4"},
            {"input": "[-1,0,3,5,9,12], 2", "expected": "-1"},
        ],
        "category": "Binary Search",
    },
    {
        "id": "valid_parentheses",
        "title": "Valid Parentheses",
        "description": "Given a string `s` containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid. An input string is valid if open brackets are closed by the same type of brackets and in the correct order.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def is_valid(s):\n    pass\n",
            "javascript": "function isValid(s) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public boolean isValid(String s) {\n        // your code here\n        return false;\n    }\n}\n",
            "cpp": "#include <string>\nusing namespace std;\nclass Solution {\npublic:\n    bool isValid(string s) {\n        // your code here\n        return false;\n    }\n};\n",
            "go": "func isValid(s string) bool {\n    // your code here\n    return false\n}\n",
        },
        "testCases": [
            {"input": "'()'", "expected": "true"},
            {"input": "'()[]{}'", "expected": "true"},
            {"input": "'(]'", "expected": "false"},
        ],
        "category": "Stacks",
    },
    {
        "id": "merge_sorted",
        "title": "Merge Sorted Arrays",
        "description": "Given two sorted integer arrays `nums1` and `nums2`, merge them into a single sorted array and return it.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def merge_sorted(nums1, nums2):\n    pass\n",
            "javascript": "function mergeSorted(nums1, nums2) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int[] mergeSorted(int[] nums1, int[] nums2) {\n        // your code here\n        return new int[]{};\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    vector<int> mergeSorted(vector<int>& nums1, vector<int>& nums2) {\n        // your code here\n        return {};\n    }\n};\n",
            "go": "func mergeSorted(nums1 []int, nums2 []int) []int {\n    // your code here\n    return nil\n}\n",
        },
        "testCases": [
            {"input": "[1,3,5], [2,4,6]", "expected": "[1,2,3,4,5,6]"},
            {"input": "[1,2,3], []", "expected": "[1,2,3]"},
            {"input": "[], [4,5]", "expected": "[4,5]"},
        ],
        "category": "Arrays & Hashing",
    },
    {
        "id": "climbing_stairs",
        "title": "Climbing Stairs",
        "description": "You are climbing a staircase. It takes `n` steps to reach the top. Each time you can either climb 1 or 2 steps. In how many distinct ways can you climb to the top?",
        "difficulty": "easy",
        "starterCode": {
            "python": "def climb_stairs(n):\n    pass\n",
            "javascript": "function climbStairs(n) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int climbStairs(int n) {\n        // your code here\n        return 0;\n    }\n}\n",
            "cpp": "class Solution {\npublic:\n    int climbStairs(int n) {\n        // your code here\n        return 0;\n    }\n};\n",
            "go": "func climbStairs(n int) int {\n    // your code here\n    return 0\n}\n",
        },
        "testCases": [
            {"input": "2", "expected": "2"},
            {"input": "3", "expected": "3"},
            {"input": "5", "expected": "8"},
        ],
        "category": "Dynamic Programming",
    },
    {
        "id": "find_peak",
        "title": "Find Peak Element",
        "description": "A peak element is an element that is strictly greater than its neighbors. Given an integer array `nums`, find a peak element and return its index. You may imagine that `nums[-1] = nums[n] = -infinity`.",
        "difficulty": "medium",
        "starterCode": {
            "python": "def find_peak(nums):\n    pass\n",
            "javascript": "function findPeak(nums) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public int findPeakElement(int[] nums) {\n        // your code here\n        return 0;\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    int findPeakElement(vector<int>& nums) {\n        // your code here\n        return 0;\n    }\n};\n",
            "go": "func findPeakElement(nums []int) int {\n    // your code here\n    return 0\n}\n",
        },
        "testCases": [
            {"input": "[1,2,3,1]", "expected": "2"},
            {"input": "[1,2,1,3,5,6,4]", "expected": "5"},
        ],
        "category": "Binary Search",
    },
    {
        "id": "count_occurrences",
        "title": "Count Character Occurrences",
        "description": "Write a function that takes a string and returns a dictionary (or map) of each character and its count. Only count alphabetic characters and ignore case.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def count_chars(s):\n    pass\n",
            "javascript": "function countChars(s) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public Map<Character, Integer> countChars(String s) {\n        // your code here\n        return new HashMap<>();\n    }\n}\n",
            "cpp": "#include <string>\n#include <map>\nusing namespace std;\nclass Solution {\npublic:\n    map<char, int> countChars(string s) {\n        // your code here\n        return {};\n    }\n};\n",
            "go": "func countChars(s string) map[rune]int {\n    // your code here\n    return nil\n}\n",
        },
        "testCases": [
            {"input": "'Hello World'", "expected": "{'h':1,'e':1,'l':3,'o':2,'w':1,'r':1,'d':1}"},
            {"input": "'aab'", "expected": "{'a':2,'b':1}"},
        ],
        "category": "Strings",
    },
    {
        "id": "matrix_rotate",
        "title": "Rotate Matrix 90 Degrees",
        "description": "Given an n x n 2D matrix, rotate it 90 degrees clockwise in-place.",
        "difficulty": "medium",
        "starterCode": {
            "python": "def rotate(matrix):\n    pass\n",
            "javascript": "function rotate(matrix) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public void rotate(int[][] matrix) {\n        // your code here\n    }\n}\n",
            "cpp": "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n    void rotate(vector<vector<int>>& matrix) {\n        // your code here\n    }\n};\n",
            "go": "func rotate(matrix [][]int) {\n    // your code here\n}\n",
        },
        "testCases": [
            {"input": "[[1,2,3],[4,5,6],[7,8,9]]", "expected": "[[7,4,1],[8,5,2],[9,6,3]]"},
            {"input": "[[5,1,9,11],[2,4,8,10],[13,3,6,7],[15,14,12,16]]",
             "expected": "[[15,13,2,5],[14,3,4,1],[12,6,8,9],[16,7,10,11]]"},
        ],
        "category": "Arrays & Hashing",
    },
    {
        "id": "anagram_check",
        "title": "Valid Anagram",
        "description": "Given two strings `s` and `t`, return `true` if `t` is an anagram of `s`, and `false` otherwise.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def is_anagram(s, t):\n    pass\n",
            "javascript": "function isAnagram(s, t) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public boolean isAnagram(String s, String t) {\n        // your code here\n        return false;\n    }\n}\n",
            "cpp": "#include <string>\nusing namespace std;\nclass Solution {\npublic:\n    bool isAnagram(string s, string t) {\n        // your code here\n        return false;\n    }\n};\n",
            "go": "func isAnagram(s string, t string) bool {\n    // your code here\n    return false\n}\n",
        },
        "testCases": [
            {"input": "'anagram', 'nagaram'", "expected": "true"},
            {"input": "'rat', 'car'", "expected": "false"},
        ],
        "category": "Strings",
    },
    {
        "id": "stack_queue",
        "title": "Implement Queue using Stacks",
        "description": "Implement a FIFO queue using only two stacks. The implemented queue should support all the functions of a normal queue: push, peek, pop, and empty.",
        "difficulty": "medium",
        "starterCode": {
            "python": "class MyQueue:\n    def __init__(self):\n        pass\n    def push(self, x):\n        pass\n    def pop(self):\n        pass\n    def peek(self):\n        pass\n    def empty(self):\n        pass\n",
            "javascript": "class MyQueue {\n    constructor() {}\n    push(x) {}\n    pop() {}\n    peek() {}\n    empty() {}\n}\n",
            "java": "class MyQueue {\n    public MyQueue() {}\n    public void push(int x) {}\n    public int pop() { return 0; }\n    public int peek() { return 0; }\n    public boolean empty() { return true; }\n}\n",
            "cpp": "class MyQueue {\npublic:\n    MyQueue() {}\n    void push(int x) {}\n    int pop() { return 0; }\n    int peek() { return 0; }\n    bool empty() { return true; }\n};\n",
            "go": "type MyQueue struct {}\nfunc Constructor() MyQueue { return MyQueue{} }\nfunc (q *MyQueue) Push(x int) {}\nfunc (q *MyQueue) Pop() int { return 0 }\nfunc (q *MyQueue) Peek() int { return 0 }\nfunc (q *MyQueue) Empty() bool { return true }\n",
        },
        "testCases": [
            {"input": "push(1), push(2), peek(), pop(), empty()", "expected": "null, null, 1, 1, false"},
        ],
        "category": "Stacks",
    },
    {
        "id": "longest_common_prefix",
        "title": "Longest Common Prefix",
        "description": "Write a function to find the longest common prefix string amongst an array of strings. If there is no common prefix, return an empty string.",
        "difficulty": "easy",
        "starterCode": {
            "python": "def longest_common_prefix(strs):\n    pass\n",
            "javascript": "function longestCommonPrefix(strs) {\n    // your code here\n}\n",
            "java": "class Solution {\n    public String longestCommonPrefix(String[] strs) {\n        // your code here\n        return \"\";\n    }\n}\n",
            "cpp": "#include <vector>\n#include <string>\nusing namespace std;\nclass Solution {\npublic:\n    string longestCommonPrefix(vector<string>& strs) {\n        // your code here\n        return \"\";\n    }\n};\n",
            "go": "func longestCommonPrefix(strs []string) string {\n    // your code here\n    return \"\"\n}\n",
        },
        "testCases": [
            {"input": "['flower','flow','flight']", "expected": "'fl'"},
            {"input": "['dog','racecar','car']", "expected": "''"},
        ],
        "category": "Strings",
    },
]

CODING_LANGUAGES = ["python", "javascript", "java", "cpp", "go"]
LANGUAGE_DISPLAY = {
    "python": "Python",
    "javascript": "JavaScript",
    "java": "Java",
    "cpp": "C++",
    "go": "Go",
}

CS_SKILL_KEYWORDS = [
    "computer science", "software", "programming", "algorithm", "data structure",
    "machine learning", "artificial intelligence", "web development", "backend",
    "frontend", "full stack", "full-stack", "database", "cloud", "devops",
    "python", "java", "javascript", "typescript", "c++", "cpp", "c#", "go",
    "rust", "ruby", "php", "swift", "kotlin", "react", "angular", "vue",
    "node", "express", "django", "flask", "spring", "fastapi",
    "mongodb", "mysql", "postgresql", "redis", "sql", "nosql",
    "aws", "azure", "gcp", "docker", "kubernetes", "linux",
    "git", "github", "api", "rest", "graphql", "microservice",
    "html", "css", "sass", "tailwind", "bootstrap",
    "tensorflow", "pytorch", "nlp", "deep learning", "neural network",
    "cybersecurity", "network", "compiler", "operating system",
    "git", "agile", "scrum", "ci/cd", "testing", "selenium", "jest",
    "vs code", "visual studio", "xcode", "intellij", "pycharm",
]


def is_cs_resume(skills: list[str]) -> bool:
    lower_skills = [s.lower() for s in skills]
    for skill in lower_skills:
        for kw in CS_SKILL_KEYWORDS:
            if kw in skill or skill in kw:
                return True
    return False


def get_coding_questions(count: int = 3) -> list[dict]:
    import random
    picked = random.sample(CODING_QUESTIONS, min(count, len(CODING_QUESTIONS)))
    return [
        {
            "text": f"[Coding] {q['title']}: {q['description']}",
            "category": "Coding",
            "skill": q["category"],
            "type": "coding",
            "questionId": q["id"],
            "starterCode": q["starterCode"],
            "testCases": q["testCases"],
            "difficulty": q["difficulty"],
        }
        for q in picked
    ]
